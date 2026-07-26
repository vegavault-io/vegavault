// ============================================================================
// VVArcadeProgress — arcade best scores + game state, local-first with an
// optional Supabase mirror for signed-in players.
//
// WHY THIS IS NOT A REVIVAL OF `game_progress` (see D-041.3 before "fixing"
// this). The original arcade's save-state died because a SANDBOXED GAME IFRAME
// tried to push its own state cross-origin by postMessage into Supabase — six
// commits in one day, never reliable, deleted four days later. That failure
// mode is structurally absent here:
//   - the PARENT owns the arcade stage and the Supabase client;
//   - the game only posts a plain progress event to its parent;
//   - the parent does the write, with a client it already holds and a session
//     it can read directly.
// No cross-origin credential handoff, no save-state marshalling through a
// sandbox. Different design, not a second run at the old one.
//
// THE GAMES MUST WORK SIGNED OUT. localStorage is the primary write path; the
// cloud is a mirror. If Supabase is unreachable, absent, or the player is
// anonymous, nothing user-visible fails and no cloud round-trip ever blocks
// gameplay. Modelled on savedStore (git/index.html) — same guard style, same
// optimistic-write-then-revert shape, same CustomEvent dispatch.
// ============================================================================
(function () {
    'use strict';

    var TABLE = 'arcade_progress';
    var LS_PREFIX = 'vv:arcade:';
    var SLUGS = ['petri', 'tones', 'cipher', 'decode', 'stacks', 'debris'];

    // The parent creates window.supabaseClient at parse time. Read it live —
    // this script may load before that, and the client may legitimately never
    // appear (file:// use, a stripped build), in which case we stay local-only.
    function sb() {
        try { return window.supabaseClient || null; } catch (e) { return null; }
    }

    // localStorage throws outright in some privacy modes (Safari private, hard
    // cookie blocks) — not just on write, on ACCESS. Every touch is guarded.
    function lsGet(key) {
        try { return window.localStorage.getItem(key); } catch (e) { return null; }
    }
    function lsSet(key, value) {
        try { window.localStorage.setItem(key, value); return true; } catch (e) { return false; }
    }

    function isSlug(slug) { return SLUGS.indexOf(slug) >= 0; }
    function toBest(n) {
        n = Math.floor(Number(n));
        return isFinite(n) && n > 0 ? n : 0;
    }
    function toState(s) {
        return (s && typeof s === 'object' && !Array.isArray(s)) ? s : {};
    }

    // "Richer" = more unlocked content. A player who unlocked six continents
    // signed-out must not be demoted to the two on a stale cloud row, so we
    // compare weight rather than trusting recency.
    function stateWeight(state) {
        var w = 0;
        for (var k in state) {
            if (!Object.prototype.hasOwnProperty.call(state, k)) continue;
            var v = state[k];
            if (Array.isArray(v)) w += v.length;
            else if (v && typeof v === 'object') w += Object.keys(v).length;
            else if (v === true) w += 1;
            else if (typeof v === 'number' && isFinite(v)) w += v > 0 ? 1 : 0;
            else if (v) w += 1;
        }
        return w;
    }

    function mergeEntry(a, b) {
        a = a || { best: 0, state: {} };
        b = b || { best: 0, state: {} };
        var ab = toBest(a.best), bb = toBest(b.best);

        // `best` and `state` DESCRIBE THE SAME RUN, so they have to travel
        // together. Merging them independently — max() on the score, weight on
        // the state — let them come from different devices, and a real
        // two-device round trip produced exactly that: a stored row reading
        // best 9200 beside the state of the 6400 run, i.e. a score saying the
        // player had finished next to a state saying they had not. The state
        // is what would restore the globe, so the two disagreeing is not
        // cosmetic.
        if (bb > ab) return { best: bb, state: toState(b.state) };
        if (ab > bb) return { best: ab, state: toState(a.state) };

        // Equal bests: neither side owns "the" run, so fall back to whichever
        // state carries more unlocked content. This is the case the weight
        // heuristic was actually for — a player who unlocked six continents
        // signed-out must not be demoted to the two on a stale cloud row.
        return {
            best: ab,
            state: stateWeight(toState(b.state)) > stateWeight(toState(a.state))
                ? toState(b.state) : toState(a.state)
        };
    }

    function dispatch(slug, entry, synced) {
        try {
            window.dispatchEvent(new CustomEvent('vv-arcade-progress', {
                detail: { slug: slug, best: entry.best, state: entry.state, synced: !!synced }
            }));
        } catch (e) { /* CustomEvent unavailable — nothing depends on it */ }
    }

    var VVArcadeProgress = {
        slugs: SLUGS.slice(),

        // ---- local (always available, never throws) -------------------------
        local: function (slug) {
            var raw = lsGet(LS_PREFIX + slug);
            if (!raw) return { best: 0, state: {} };
            try {
                var p = JSON.parse(raw);
                return { best: toBest(p && p.best), state: toState(p && p.state) };
            } catch (e) {
                return { best: 0, state: {} };
            }
        },

        setLocal: function (slug, best, state) {
            var entry = { best: toBest(best), state: toState(state) };
            lsSet(LS_PREFIX + slug, JSON.stringify(entry));
            return entry;
        },

        all: function () {
            var out = {};
            for (var i = 0; i < SLUGS.length; i++) out[SLUGS[i]] = this.local(SLUGS[i]);
            return out;
        },

        // ---- session --------------------------------------------------------
        // Read the session live per operation, the way savedStore does. Never
        // cache a user across the session — a sign-out mid-play must take
        // effect on the very next write.
        _user: async function () {
            var client = sb();
            if (!client || !client.auth) return null;
            try {
                var res = await client.auth.getUser();
                return (res && res.data && res.data.user) || null;
            } catch (e) {
                return null;
            }
        },

        isSignedIn: async function () {
            return !!(await this._user());
        },

        // ---- load ------------------------------------------------------------
        // Signed out (or no client): returns the local map untouched.
        // Signed in: merges remote into local by max(best) / richer state, and
        // writes the merged result back to BOTH sides so neither is stale.
        load: async function () {
            var merged = this.all();
            var client = sb();
            if (!client) return merged;

            var user = await this._user();
            if (!user) return merged;

            var data, error;
            try {
                var res = await client
                    .from(TABLE)
                    .select('slug, best, state, updated_at')
                    .eq('user_id', user.id);
                data = res.data; error = res.error;
            } catch (e) {
                console.warn('[ArcadeProgress] load threw', e);
                return merged;
            }
            if (error) {
                console.warn('[ArcadeProgress] load failed', error);
                return merged;
            }

            var pushBack = [];
            (data || []).forEach(function (row) {
                if (!row || !isSlug(row.slug)) return;
                var localEntry = merged[row.slug];
                var remote = { best: toBest(row.best), state: toState(row.state) };
                var next = mergeEntry(localEntry, remote);
                merged[row.slug] = next;
                if (next.best !== localEntry.best ||
                    stateWeight(next.state) !== stateWeight(localEntry.state)) {
                    VVArcadeProgress.setLocal(row.slug, next.best, next.state);
                    dispatch(row.slug, next, true);
                }
                // Local beat the cloud (a signed-out high score) — push it up.
                if (next.best > remote.best ||
                    stateWeight(next.state) > stateWeight(remote.state)) {
                    pushBack.push({
                        user_id: user.id, slug: row.slug,
                        best: next.best, state: next.state,
                        updated_at: new Date().toISOString()
                    });
                }
            });

            // Games the cloud has never seen but localStorage has.
            SLUGS.forEach(function (slug) {
                var has = (data || []).some(function (r) { return r && r.slug === slug; });
                var e = merged[slug];
                if (!has && (e.best > 0 || stateWeight(e.state) > 0)) {
                    pushBack.push({
                        user_id: user.id, slug: slug,
                        best: e.best, state: e.state,
                        updated_at: new Date().toISOString()
                    });
                }
            });

            if (pushBack.length) {
                // Fire and forget — the merged map is already correct locally.
                try {
                    client.from(TABLE)
                        .upsert(pushBack, { onConflict: 'user_id,slug' })
                        .then(function (r) {
                            if (r && r.error) console.warn('[ArcadeProgress] merge push failed', r.error);
                        }, function (e) { console.warn('[ArcadeProgress] merge push threw', e); });
                } catch (e) {
                    console.warn('[ArcadeProgress] merge push threw', e);
                }
            }

            return merged;
        },

        // ---- record ----------------------------------------------------------
        // Writes local ALWAYS and synchronously; mirrors to Supabase only when
        // signed in, asynchronously, and never lets that round-trip block or
        // throw into the caller. Returns the local entry immediately.
        record: function (slug, best, state) {
            if (!isSlug(slug)) {
                console.warn('[ArcadeProgress] unknown slug', slug);
                return { best: 0, state: {} };
            }
            var prev = this.local(slug);
            var next = mergeEntry(prev, { best: best, state: state });
            this.setLocal(slug, next.best, next.state);
            dispatch(slug, next, false);

            var client = sb();
            if (client) {
                this._user().then(function (user) {
                    if (!user) return;
                    return client.from(TABLE).upsert({
                        user_id: user.id, slug: slug,
                        best: next.best, state: next.state,
                        updated_at: new Date().toISOString()
                    }, { onConflict: 'user_id,slug' }).then(function (r) {
                        if (r && r.error) {
                            console.warn('[ArcadeProgress] upsert failed', r.error);
                            return;
                        }
                        dispatch(slug, next, true);
                    });
                }).catch(function (e) {
                    // Local write already succeeded; the cloud is a mirror.
                    console.warn('[ArcadeProgress] sync failed', e);
                });
            }

            return next;
        }
    };

    window.VVArcadeProgress = VVArcadeProgress;
})();
