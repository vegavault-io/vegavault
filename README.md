# VegaVault

**A public atlas of declassified and authoritative UAP records on an interactive 3D globe.**
Live: [vegavault.netlify.app](https://vegavault.netlify.app) · brand domain: vegavault.io (DNS pending)

VegaVault takes government and institutional records of *reported* unidentified anomalous phenomena — the
US Department of War's PURSUE releases, the USAF's Project Blue Book unknowns, and France's GEIPAN/CNES
case files — normalizes them into one schema, and puts every one of them on a globe with a card that
cites where it came from.

> **What this is not.** These are records *of reports*, not evidence of anything anomalous. Blue Book
> "UNKNOWN" means *unexplained after investigation*, not extraterrestrial. Every card links to its primary
> source so a reader can check us. That posture — provenance over spectacle — is the product.

| | |
|---|---|
| **Records** | Live counts on the Catalog card (`vw_region_dashboard` is the authority — never hardcode totals) |
| **Regions** | World → 195 countries → US states & French départements |
| **Stack** | Vanilla JS + CesiumJS globe · TiddlyWiki cards in an iframe · Supabase (Postgres + Edge Functions) · Netlify static hosting |
| **Build** | No bundler for the app. One build step for the wiki cards. |

---

## Quickstart

```bash
git clone https://github.com/vegavault-io/vegavault.git
cd vegavault/git          # git/ is the publish directory — the app runs straight out of it
python -m http.server 8080
# open http://127.0.0.1:8080
```

That is the whole dev loop for the app: **there is no build step for the frontend.** Edit
`index.html` / `vegavault.js` / `marine.js` / `space.js`, reload the page.

Working on the **cards** (the wiki) needs one build step — see [Repo layout](#repo-layout) and
[docs/RUNBOOK.md](docs/RUNBOOK.md#rebuilding-the-wiki).

> **Note on the layout.** The whole working tree is versioned. `git/` is not a nested repo — it is simply the
> directory Netlify publishes. Edit anywhere; deploy from `git/`.

---

## Repo layout

```
uap/
├── git/                      ← THE PUBLISH DIRECTORY (Netlify serves this as-is; no build step)
│   ├── index.html            ── app shell: Cesium globe, chat, modals, split panes
│   ├── vegavault.js          ── globe engine: layers, pins, fly-to, region navigation
│   ├── space.js              ── VVSpace: orbital records draw real orbits; lunar records fly to the Moon
│   ├── marine.js             ── VVMarine: sea records name + shade their water body
│   ├── vegavaultwiki.html    ── BUILT ARTIFACT — do not hand-edit (see wiki-folder/)
│   └── data/                 ── lazy-fetched JSON: records, boundaries, marine gazetteer, geo-aliases
│
├── wiki-folder/              ← SOURCE for the wiki. Edit here, then build.
│   ├── tiddlers/             ── the cards, pills, handlers, stylesheet
│   └── build-local.ps1       ── builds tiddlers → git/vegavaultwiki.html
│
├── scripts/                  ← data pipeline (build-*.mjs → git/data/, push-*.mjs → Supabase)
├── supabase/functions/       ← chat-agent edge function ("ARCHIVIST")
├── dataSets/                 ← raw source data + SOURCES.md (the inclusion gate)
└── docs/                     ← you are here
```

---

## Documentation

Read in this order.

| Doc | What it answers |
|---|---|
| **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)** | How the two frames talk, what a `gislink` is, how a click becomes a card. Read this first. |
| **[docs/DATA.md](docs/DATA.md)** | Where every record comes from, the inclusion gate, the schemas, how to add a source or enrich one. |
| **[docs/RUNBOOK.md](docs/RUNBOOK.md)** | Build, deploy, secrets, infrastructure, and what to do when something breaks. |
| **[docs/CONTRIBUTING.md](docs/CONTRIBUTING.md)** | Conventions, the invariants you must not break, how to get a change in. |
| **[docs/DECISIONS.md](docs/DECISIONS.md)** | Why things are the way they are. Check here before "fixing" something that looks wrong. |
| **[docs/CHANGELOG.md](docs/CHANGELOG.md)** | What changed, when, by whom. |
| **[dataSets/SOURCES.md](dataSets/SOURCES.md)** | The source register: licence, ToS, volume, compliance posture per source. |

---

## The five invariants

Break these and you break the product's reason to exist. They are enforced in review; see
[docs/CONTRIBUTING.md](docs/CONTRIBUTING.md#invariants).

1. **Never invent a coordinate.** A record with no location gets no pin and says so on its card. An orbital
   record reads "Earth orbit"; a lunar record reads "Lunar"; a combatant command reads "U.S. Central Command
   (AOR)" — not a plausible-looking dot in a desert.
2. **Every record cites its source, and the link works.** The card's source badge goes to the real record.
3. **`gislink` ids are append-only.** They are permanent public identifiers (deep links, shares, the chat).
   Builds print `newMints` — it must be `0` unless you are genuinely adding records.
4. **GEIPAN is indexed, not republished.** Bare facts + our own gloss + a deep link + the CNES notice
   verbatim. Never copy the narrative columns. This is the condition of our right to use it at all.
5. **Cards are identical across sources.** Same fields, same order, same place — a reader learns the layout
   once. Sources differ only in *which* fields they can fill, and in their provenance footer.

---

## Status

Working: globe + records + regions + institutions, normalized dense cards, ARCHIVIST chat (Claude, tool-using),
orbital/lunar fly-tos, sea-body shading, geolocation, deep links, PWA.

Known gaps and next steps live in [docs/CHANGELOG.md](docs/CHANGELOG.md#open) — check there before starting work.

## Licence & attribution

The code is **MIT-licensed** (see [LICENSE](LICENSE)); the project itself is non-commercial. The *data* is
not ours to relicense: each source carries its own licence and attribution, recorded per-record and
summarized in [dataSets/SOURCES.md](dataSets/SOURCES.md) and [COMPLIANCE.md](COMPLIANCE.md). US Government
records (war.gov, Blue Book) are public domain. GEIPAN content is © CNES, used under the educational-use
exception with the mandatory notice. These sources do not endorse VegaVault, and any errors are ours.
