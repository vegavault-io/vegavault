# VegaVault — project instructions

Read this before touching anything. Full docs: [README.md](README.md) → [docs/](docs/).

## What this is

A public atlas of declassified UAP records (live counts on the Catalog card — never hardcode totals; three
public sources today: war.gov/PURSUE, Blue Book unknowns, GEIPAN + 145 institutions) on a Cesium globe,
with TiddlyWiki cards in an iframe. Live at vegavault.netlify.app. **The product is provenance, not
spectacle:** these are records *of reports*, and every card cites where it came from.

## Orientation (in this order)

1. **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)** — the two-frame model, `gislink`, how a click becomes a card.
2. **[docs/DECISIONS.md](docs/DECISIONS.md)** — **read before "fixing" anything that looks wrong.** Several
   odd-looking things are deliberate and were already re-litigated at real cost.
3. **[docs/RUNBOOK.md](docs/RUNBOOK.md)** — build, deploy, secrets, and what to do when it breaks.
4. **[docs/DATA.md](docs/DATA.md)** — sources, the inclusion gate, schemas, how to add/enrich a source.

## The invariants — do not break these

1. **Never invent a coordinate.** No location → no pin → the card *says why* (in the Location row, not a
   caveat paragraph — D-023). Offworld reads "Earth orbit" / "Lunar"; a combatant command reads
   "U.S. Central Command (AOR)". A dot on a map is a factual claim. This extends to enrichment: never let
   Google Places put a wrong address/phone on a card — the gate stays strict (D-024).
2. **Every record cites its source, and the link resolves.** On record cards that citation is the injected
   **source tag pill** (its tooltip carries the provenance prose, and GEIPAN's CNES notice); the pill points
   at the source's canonical landing page, not the individual asset (war-gov → the DoW PURSUE page; D-025).
3. **`gislink` ids are append-only.** Builds print `newMints` — it must be `0` unless you are genuinely adding
   records. A nonzero value you did not intend means a source id shifted and you just renumbered existing
   records, breaking every deep link to them.
4. **Every record shows its source's actual text — attributed, deep-linked, under notice-and-takedown.** These
   are public records: US-federal / PD-by-age / OGL sources carry full text as of right; rights-reserved sources
   (GEIPAN/CNES, Italy AM, modern foreign) are reproduced as the source's *attributed* content under
   non-commercial fair-use, with the source's copyright **acknowledged** (GEIPAN keeps the CNES notice verbatim)
   and a rights/takedown contact (**team@vegavault.io**) — NOT relabelled public-domain (D-030, supersedes D-009).
   Source text lives in Supabase and is served **per-record on demand**; the bulk archive + secrets stay out of
   the public repo. Reproducing rights-reserved text is a documented risk-tolerance call — see COMPLIANCE.md §0.5.
   Non-English sources (GEIPAN FR, Italy IT, Chile ES) show a VegaVault **English translation by default** — a
   clearly-marked derivative, `body_long_en` — with the original attributed source text one toggle away (D-032).
5. **Records share ONE card layout; institutions are the deliberate exception.** All record sources
   (WGV/BB/GEI/CAN/ITA/UK/CL) use the same fields in the same order — a new record source must not add a layout.
   Institution cards are **business listings** (website/address/phone — D-024); that divergence is intended,
   not a licence to fork the record template.
6. **Files and DB must agree.** The globe reads static JSON; the cards and chat read Supabase. Change a record
   in a build script → **push it to Supabase**, or the card will contradict its own pin. (The `institutions`
   table + its `seed_institutions` RPC DDL live on the DB, recorded — not defined — in `supabase/migrations/`.)

## Gotchas that have already bitten

- **Rebuild the wiki from PowerShell.** `wiki-folder/build-local.ps1`. Invoking it from bash can fail
  *silently* and leave you testing a stale wiki — always confirm your change is in `git/vegavaultwiki.html`.
- **Deploy with `node scripts/deploy.mjs`.** Netlify's build workspace persists between deploys, so a deleted
  file keeps being served unless the manifest prunes it (D-013). Deploying any other way fails the build.
  The signed URL sometimes has a double slash (`//proxy/`) → 404; fix to a single slash. Pushing to GitLab does
  **not** deploy; push *and* deploy.
- **New Supabase table:** RLS alone is not enough — default grants make it anon-writable. You must
  `REVOKE INSERT/UPDATE/DELETE FROM anon, authenticated`.
- **war.gov images are unreachable** (Akamai blocks hotlinks, proxies, and bursts). Settled — see D-006. Don't
  try again without a self-hosting plan.
- **When the chat is dumb, suspect the tool schema, not the model.** A tool that cannot express the question
  guarantees a bad answer (D-011).

## Working style

- **Verify by running.** There is no test suite; drive the real app headlessly (Playwright + `msedge`), collect
  `pageerror`s, assert on the DOM a user would see. Do not report success from having written plausible code.
- **Report honestly.** If something is broken or blocked, say so and say what would unblock it.
- **Comment the why, never the what.**
- **Never include Claude/Anthropic attribution in commit messages.**
- **Never commit media** (the raw archives are GBs).

## Leave the trail (required)

Before you end a session in which you changed anything:

1. Add an entry to **[docs/CHANGELOG.md](docs/CHANGELOG.md)** — what changed, and anything the next session
   must know. Move anything you finished out of `## Open`; add anything you discovered into it.
2. Add an ADR to **[docs/DECISIONS.md](docs/DECISIONS.md)** if you made a judgement call someone might later
   undo.

The next session — human or model — starts from what you wrote down. This is not bookkeeping; it is the
handoff.
