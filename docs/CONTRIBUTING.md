# Contributing

For humans and for AI agents. Both are expected; both follow the same rules.

---

## Before you change anything

1. Read [ARCHITECTURE.md](ARCHITECTURE.md) — the two-frame model and `gislink` are not optional context.
2. Skim [DECISIONS.md](DECISIONS.md) — **several odd-looking things are deliberate**, and at least one was
   already re-litigated at real cost. If your change reverses an ADR, say so explicitly and update it.
3. Check [CHANGELOG.md](CHANGELOG.md#open) — someone may already be on it.

---

## Invariants

These are the product. A change that breaks one is wrong even if it works.

| # | Invariant | How it's enforced |
|---|---|---|
| 1 | **Never invent a coordinate.** No location → no pin → the card says why. | D-002, D-003 |
| 2 | **Every record cites its source, and the link resolves.** | D-009; card `source_url` |
| 3 | **`gislink` is append-only.** Builds print `newMints`; it must be `0`. | D-008 |
| 4 | **GEIPAN is indexed, never republished.** Facts + gloss + deep link + CNES notice verbatim. | D-009 |
| 5 | **Cards are identical across sources.** Same fields, same order. Sources differ only in *which* fields they fill and in the provenance footer. | D-007 |
| 6 | **Files and DB agree.** Change a record in a build script → push to Supabase. | D-005 |

---

## Conventions

### Comments
Comment the **why**, never the what. A comment that says what the next line does is noise; a comment that says
*why the branch order matters* is the difference between a working app and a silently-reintroduced bug.

```js
// GOOD — states a constraint the code cannot show:
// The alias table is consulted BEFORE the coordinate test because tokens like
// CENTCOM DO carry a crude region centroid; take the coordinate branch first and
// the card renders a bare "CENTCOM" on a point that implies precision we never had.

// BAD:
// check the alias table, then check coordinates
```

### Commit messages
- Describe the change and its consequence. Wrap at ~72.
- **Never include Claude/Anthropic attribution** — no co-author lines, no "generated with" footers.

### Style
- Vanilla JS, no bundler, no framework. Match the file you are in.
- Colours come from VV-ICD-001: amber `#FFB000` is the *sole* hero hue; the domain colours (air/sea/space/
  lunar) are reserved for the **map** and are not used as UI chrome.
- Fonts: Michroma (wordmark), Chakra Petch (UI), Public Sans (prose), IBM Plex Mono (data/labels).

---

## Definition of done

A change is done when **all** of these are true:

- [ ] It works — *verified by running it*, not by reading it. Headless check or a screenshot.
- [ ] Data changes are pushed to Supabase **and** the card, the pin, and the chat all agree.
- [ ] `newMints: 0` (unless you intentionally added records — then say so).
- [ ] The wiki was **rebuilt** if you touched `wiki-folder/` — and you *confirmed* the built file contains
      your change (the build can fail silently; see RUNBOOK §2).
- [ ] No console errors on load.
- [ ] [CHANGELOG.md](CHANGELOG.md) updated.
- [ ] An ADR added to [DECISIONS.md](DECISIONS.md) if you made a judgement call someone might later undo.

---

## Verifying your work

There is no test suite. There is something better and cheaper: **drive the real app headlessly.**

```js
// scratchpad/verify-<thing>.cjs
const { chromium } = require('<…>/playwright-core');
const b = await chromium.launch({ channel: 'msedge', headless: true });
const p = await b.newPage();
p.on('pageerror', e => errors.push(e.message));           // ALWAYS collect errors
await p.goto('http://127.0.0.1:8092');
await p.waitForFunction(() => window.viewer && window.viewer.dataSources.length > 0);
await p.evaluate(() => window.flyToGislink('GEI-0236')); // exercise the real path
// assert on the DOM the user would actually see
```

Things worth asserting, learned from real bugs:
- a card from **each** source renders the **same** field set;
- offworld records have **no** coordinates and read "Earth orbit"/"Lunar";
- no aliased token (`CENTCOM`) leaks as a bare string;
- `newMints` is 0;
- **zero** page errors.

---

## For AI agents working in this repo

You are a first-class contributor here; act like a careful one.

- **Read [DECISIONS.md](DECISIONS.md) before changing anything that looks wrong.** Much of what looks like a
  bug is a scar. D-006 (thumbnails) and D-003 (alias order) in particular have already cost time.
- **Verify by running.** Do not report success from having written plausible code. Every claim in your summary
  should be backed by output you actually saw.
- **Report honestly.** If something is broken or blocked, say so plainly and say what would unblock it. A
  known gap that is written down is worth more than a silent one.
- **Leave the trail.** Update [CHANGELOG.md](CHANGELOG.md) and add an ADR when you make a call. The next
  session — human or model — starts from what you wrote down.
- **Session hooks:** `.claude/` in the repo root carries the project instructions and hooks that remind you to
  do this. Do not remove them.

---

## Onboarding a collaborator

```bash
git clone https://github.com/vegavault-io/vegavault.git
cd vegavault
cd git && python -m http.server 8080     # the app runs with no build step
```

The whole tree is versioned, so a collaborator can change a card, a build script, or the chat agent on day one.
Two things are **not** in the repo and must be obtained separately:

- **Upstream source clones** (`dataSets/sources/pursue-ufo-files/`, `uap-disclosure-archive/`) — clone them if
  you need to re-run a builder. They are other people's repos, not ours to vendor.
- **Secrets** — the Supabase service key and `ANTHROPIC_API_KEY` (see [RUNBOOK.md](RUNBOOK.md#4-secrets--keys)).
  Nothing secret is in the repo; the client-side anon key is public by design.
