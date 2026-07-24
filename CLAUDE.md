# VegaVault, project instructions

Read this before touching anything. Full docs: [README.md](README.md) → [docs/](docs/).

## What this is

A public atlas of declassified UAP records on a Cesium globe, with TiddlyWiki cards in an iframe.
Live at vegavault.io. Record counts come from the Catalog card; never hardcode totals. These are records
of reports, and every card cites its source.

## Orientation (in this order)

1. [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): the two-frame model, `gislink`, how a click becomes a card.
2. [docs/DECISIONS.md](docs/DECISIONS.md): read before fixing anything that looks wrong. Several
   odd-looking things are deliberate and were already re-litigated at real cost.
3. [docs/RUNBOOK.md](docs/RUNBOOK.md): build, deploy, secrets, recovery.
4. [docs/DATA.md](docs/DATA.md): sources, schemas, adding or enriching a source.
5. [COMPLIANCE.md](COMPLIANCE.md): content rights, notices, attribution, repository policy.

## Invariants

1. **Coordinates come from the source or a gazetteer, never guessed.** Unlocated records are card-only;
   the Location row carries a categorical label ("Earth orbit", "Lunar", "U.S. Central Command (AOR)")
   via the alias table (D-023). Enrichment follows the same rule: the Google Places gate stays strict
   (D-024).
2. **Every record cites its source, and the link resolves.** The citation is the source tag pill; its
   tooltip carries the provenance notices, and it points at the source's canonical landing page (D-025).
3. **`gislink` ids are append-only.** Builds print `newMints`; it must be 0 unless records were added.
   An unintended nonzero means a source id shifted and existing deep links broke.
4. **Content rights follow [COMPLIANCE.md](COMPLIANCE.md).** Rights buckets, required notices, the
   takedown contact, and the repository exclusion list live there; do not restate them in other docs.
   Non-English sources default to a labeled English translation with the original one toggle away (D-032).
5. **One card layout for all record sources.** Same fields, same order; a new source must not add a
   layout. Institution cards are business listings (D-024), the sole intended divergence.
6. **Files and DB must agree.** The globe reads static JSON; cards and chat read Supabase. Change a
   record in a build script, then push it to Supabase. (The `institutions` table and its
   `seed_institutions` RPC DDL live on the DB, recorded in `supabase/migrations/`.)

## Gotchas that have already bitten

- **Rebuild the wiki from PowerShell** (`wiki-folder/build-local.ps1`). Invoking it from bash can fail
  silently; confirm your change landed in `git/vegavaultwiki.html`.
- **Branch: `preprod` by default; `main` is the release branch.** A push to `main` deploys to production
  (vegavault.io) via CI in about 11 seconds with no gate. Promotion is the owner's call:
  `git checkout main && git merge --no-ff preprod && git push origin main`. Before any `main` push,
  re-run `node scripts/deploy.mjs` (no args) and commit `git/netlify-manifest.txt` if it changed.
  Preprod builds at https://preprod--vegavault.netlify.app on every `preprod` push; check it before
  requesting promotion. Preprod shares production's Netlify site, env vars, functions, Supabase, and
  Blobs; this is accepted (owner decision). Do not propose a second Netlify site.
- **Deploy with `node scripts/deploy.mjs`.** Netlify's build workspace persists between deploys; a
  deleted file keeps being served unless the manifest prunes it (D-013). If the signed URL contains
  `//proxy/`, fix to a single slash. Pushing to GitLab does not deploy; push and deploy.
- **New Supabase table:** RLS alone is not enough; default grants make it anon-writable. Run
  `REVOKE INSERT/UPDATE/DELETE FROM anon, authenticated`.
- **war.gov images are unreachable** (Akamai blocks hotlinks, proxies, and bursts). Settled, D-006.
- **When the chat is dumb, suspect the tool schema, not the model** (D-011).

## Working style

- **Verify by running.** No test suite; drive the app headlessly (Playwright + `msedge`), collect
  `pageerror`s, assert on the DOM. Do not report success from plausible code.
- **Report accurately.** If something is broken or blocked, say so and what would unblock it.
- **Comment the why, never the what.**
- **No Claude/Anthropic attribution in commit messages.**
- **Never commit media** (raw archives are GBs).

## Leave the trail (required)

Before ending a session that changed anything:

1. Add an entry to [docs/CHANGELOG.md](docs/CHANGELOG.md): what changed, what the next session must
   know. Move finished items out of `## Open`; add discovered items into it.
2. Add an ADR to [docs/DECISIONS.md](docs/DECISIONS.md) for any judgement call someone might later undo.

The next session starts from what you wrote down.
