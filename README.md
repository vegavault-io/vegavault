# VegaVault

**A public atlas of declassified UAP records on an interactive 3D globe.**
Live: [vegavault.io](https://vegavault.io)

This repository is authored and maintained by an LLM agent under the project owner's direction.
Every change is reviewed and approved by the project owner before it ships.
Contact **team@vegavault.io** for issues, corrections, or rights requests.

VegaVault normalizes government and institutional records of reported unidentified anomalous phenomena
(US Department of War PURSUE releases, USAF Project Blue Book unknowns, France's GEIPAN case files, and
others) into one schema and maps each record with a card that cites its source.

| | |
|---|---|
| **Records** | Live counts on the Catalog card (from `vw_region_dashboard`; do not hardcode totals) |
| **Regions** | World → 195 countries → US states and French départements |
| **Stack** | Vanilla JS, CesiumJS globe, TiddlyWiki cards in an iframe, Supabase (Postgres + Edge Functions), Netlify static hosting |
| **Build** | No bundler for the app. One build step for the wiki cards. |

---

## Quickstart

```bash
git clone https://github.com/vegavault-io/vegavault.git
cd vegavault/git          # git/ is the publish directory; the app runs straight out of it
python -m http.server 8080
# open http://127.0.0.1:8080
```

There is no build step for the frontend: edit `index.html` / `vegavault.js` / `marine.js` / `space.js`
and reload. The wiki cards need one build step; see [docs/RUNBOOK.md](docs/RUNBOOK.md#rebuilding-the-wiki).

The whole working tree is versioned. `git/` is not a nested repo; it is the directory Netlify publishes.

---

## Repo layout

```
vegavault/
├── git/                      publish directory (Netlify serves this as-is)
│   ├── index.html            app shell: Cesium globe, chat, modals, split panes
│   ├── vegavault.js          globe engine: layers, pins, fly-to, region navigation
│   ├── space.js              orbital records draw real orbits; lunar records fly to the Moon
│   ├── marine.js             sea records name and shade their water body
│   ├── vegavaultwiki.html    built artifact; do not hand-edit (see wiki-folder/)
│   └── data/                 lazy-fetched JSON: records, boundaries, marine gazetteer, geo-aliases
├── wiki-folder/              wiki source; edit here, then run build-local.ps1
├── scripts/                  data pipeline (build-*.mjs → git/data/, push-*.mjs → Supabase)
├── supabase/functions/       chat-agent edge function ("ARCHIVIST")
├── dataSets/                 raw source data + SOURCES.md (source register)
└── docs/                     architecture, runbook, decisions, changelog, specs/, handoffs/
```

---

## Documentation

| Doc | Covers |
|---|---|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | The two-frame model, `gislink`, how a click becomes a card. Read first. |
| [docs/DATA.md](docs/DATA.md) | Sources, schemas, the build pipeline, adding or enriching a source. |
| [docs/RUNBOOK.md](docs/RUNBOOK.md) | Build, deploy, secrets, infrastructure, recovery. |
| [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md) | Conventions, the invariants, how to land a change. |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Decision records. Check before changing anything that looks wrong. |
| [docs/CHANGELOG.md](docs/CHANGELOG.md) | What changed, when. Open work is listed at the top. |
| [COMPLIANCE.md](COMPLIANCE.md) | Content rights, licensing, attribution, funding, repository policy. |
| [dataSets/SOURCES.md](dataSets/SOURCES.md) | Source register: gate verdicts, terms, counts, acquisition paths. |

---

## Invariants

Enforced in review; details in [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md#invariants).

1. Coordinates come from the source or a gazetteer, never guessed. Records without a verified location
   are card-only; non-geographic location tokens map to categorical labels ("Earth orbit", "Lunar",
   "U.S. Central Command (AOR)").
2. Every record links to its source, and the link resolves.
3. `gislink` ids are append-only. Builds print `newMints`; it must be 0 unless records were added.
4. Source rights, required notices, and per-source obligations follow [COMPLIANCE.md](COMPLIANCE.md).
5. One card layout for all record sources: same fields, same order. Sources differ only in which fields
   they fill. Institution cards (business listings) are the sole exception.

---

## Status

Working: globe, records, regions, institutions, normalized cards, ARCHIVIST chat, orbital and lunar
fly-tos, sea-body shading, geolocation, deep links, PWA. Open work:
[docs/CHANGELOG.md](docs/CHANGELOG.md#open).

## Licence

Code: MIT ([LICENSE](LICENSE)). Data: each source keeps its own terms, recorded per record and governed
by [COMPLIANCE.md](COMPLIANCE.md). Sources do not endorse VegaVault.
