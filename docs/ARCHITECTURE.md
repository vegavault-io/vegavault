# Architecture

How VegaVault is put together, and why. If you read one doc before touching the code, read this one.

---

## 1. The two-frame model

VegaVault is **two applications in one page**, joined by a single shared identifier.

```
┌──────────────────────────────────────────────────────────────────┐
│  index.html  — THE SHELL (parent frame)                          │
│  ┌────────────────────────┐  ┌────────────────────────────────┐  │
│  │  <iframe>              │  │  #cesiumContainer              │  │
│  │  vegavaultwiki.html    │  │  CesiumJS globe                │  │
│  │  (TiddlyWiki)          │  │  vegavault.js                  │  │
│  │                        │  │  + space.js  (orbits/Moon)     │  │
│  │  = THE CARDS           │  │  + marine.js (sea shading)     │  │
│  │  = THE PILLS           │  │  = THE MAP                     │  │
│  └────────────────────────┘  └────────────────────────────────┘  │
│         ▲          │                  ▲            │             │
│         │  postMessage               │  location.hash            │
│         └──────────┴───────────────────┴───────────┘             │
│                    joined by  gislink                            │
└──────────────────────────────────────────────────────────────────┘
```

**The wiki never repaints the globe. The globe never writes a card.** Each announces intent; the other acts.
That separation is the single most important rule in the codebase — it is what keeps a 10 MB wiki and a
Cesium scene from deadlocking each other.

### The two directions

| Direction | Mechanism | Where |
|---|---|---|
| **wiki → globe** | `window.top.location.hash = 'flyto-record:<gislink>'` | any pill/card in `wiki-folder/tiddlers/` |
| **globe → wiki** | `postMessage({type:'navigate-by-gislink', gislink})` | `vegavault.js` → `$__custom_parent-message-handler.tid` |

Why a *hash* for wiki→globe and *postMessage* for globe→wiki? The hash doubles as a **deep link** — paste
`…/#flyto-record:GEI-0236` into a browser and the app boots straight to that record. The parent owns the URL,
so the parent owns history. (`__vvSuppressFlyto` exists to stop Back/Forward replays from re-emitting a hash
and looping — see `suppressFlyto()`.)

---

## 2. `gislink` — the spine

Every addressable thing in VegaVault has a `gislink`. It is the join key between the globe, the cards, the
database, and the chat. **It is a permanent public identifier: append-only, never renumbered.**

| Prefix | Thing | Example |
|---|---|---|
| `WGV-####` | war.gov / PURSUE record | `WGV-0140` |
| `BB-#####` | Project Blue Book unknown | `BB-00001` |
| `GEI-####` | GEIPAN / CNES case | `GEI-0236` |
| `HAT-#####` | Hatch *U* database case (retired; ids reserved) | `HAT-00767` |
| `CAN-#####` · `ITA-####` · `UK-####` | Canada LAC · Italy AM · UK TNA record | `CAN-00602` |
| `INST-####` | Institution / programme | `INST-0015` |
| `GEO-<ISO>` | Region (ISO 3166) | `GEO-WORLD`, `GEO-US`, `GEO-US-TN`, `GEO-FR-31` |
| `GEO-OW-{EO,LO,LS,OS}` | Off-world region card (Earth/Lunar Orbit, Lunar Surface, Other Space) | `GEO-OW-EO` |

Ids are frozen in **append-only crosswalks** at `dataSets/uap/crosswalk/*.json` (source-id → gislink). Every
build prints `newMints`. **If `newMints` is not 0 and you did not intend to add records, stop and find out
why** — a changed source id will otherwise silently renumber records and break every existing deep link.

`CONUS` is a permanent alias of `GEO-WORLD` (a fossil from the fcATLAS lineage; kept because old links use it).

---

## 3. What happens when you click a pin

```
1. Cesium click handler (vegavault.js)
       │ reads entity.properties.gislink
       ▼
2. showUapScene(gislink)
       ├── pin found  → highlight, flyTo, and if domain==='sea' → VVMarine.showSeaRecord() shades the basin
       └── no pin     → VVSpace.showOffworldRecord() draws the orbit / flies to the Moon
       │               (if that also declines: the record is genuinely unlocated → card only)
       ▼
3. navigateWikiByGislink(gislink)   → postMessage into the iframe
       ▼
4. parent-message-handler.tid → materializeUapCard(gislink)
       ├── fetch the row from Supabase (uap_records), promise-cached per gislink
       ├── normalizeRow(row)  → the canonical field set (identical for all 5 sources)
       ├── cardBody(row)      → the ONE dense template
       └── $tw.wiki.addTiddler(...)  → a transient card, cached for the session
       ▼
5. Card opens at the top of the story river.
```

**No record card is baked into the wiki.** Every record card materializes on demand from Supabase. This is
why the wiki is 10 MB and not 400 MB. The materialized tiddler *is* the cache (`transient-card: yes`); the
promise map prevents duplicate fetches in flight.

---

## 4. The normalized card

**One template. Every source. Same fields, same order, same place.** Defined in
`$__custom_parent-message-handler.tid`: `normalizeRow()` → `cardBody()`. Spec:
[NORMALIZED_DASHBOARD_SPEC.md](../NORMALIZED_DASHBOARD_SPEC.md).

Canonical fields: **External ID · Location · Incident date · Report date · Agency · Detail · Summary**.
(The **Coordinates row was retired** — the pin shows the position; D-023. Dates render international
military style, `26 OCT 1966`.)

Two card families now diverge on purpose (they share `normalizeRow`/`cardBody` but fill different rows):
- **Records** (WGV/BB/GEI/CAN/ITA/UK): no Source row, no provenance footer. Source identity + the full
  provenance prose (and GEIPAN's CNES notice) ride on an **injected source tag pill** (region-pills.tid),
  alongside an **incident-region pill** that opens the region card. A **country flag** sits in the title bar
  (`iso-country` field → custom-title template). Two-column head: the spec grid beside the placeholder-art
  source-file **tiles** (D-020). See D-022/D-023.
- **Institutions**: a **business listing** (D-024). Leads with a **Website** row (host + favicon), then
  **Address** (→ Google Maps) and **Phone** rows from Google Places enrichment when present — no "Institutions"
  source row, no provenance footer. Defunct/dormant status shown as a Detail row.

Every external URL on a card carries a **favicon** (DuckDuckGo icon service, hidden on error).

Two things deserve special attention because they are easy to get wrong:

### There is no "type" column
There is no air/sea/space/lunar field on the card. **Environment rides on `location`** (what the reader sees)
plus a hidden **`env`** tag (what the machine uses: `surface | sea | earth-orbit | lunar | non-geo`). `env`
drives the globe and the filters and is never displayed.

### Location resolution order (this order is load-bearing)
```
domain === 'space'          → env 'earth-orbit', location "Earth orbit",  coords DROPPED
domain === 'lunar'          → env 'lunar',       location "Lunar",        coords DROPPED
locationName in geo-aliases → env 'non-geo',     location "U.S. Central Command (AOR)", coords DROPPED
domain === 'sea'            → env 'sea',         location = named water body (point-in-polygon, marine.geojson)
has coords + a place name   → env 'surface',     location = the place name
nothing                     → env 'non-geo',     location = best available label, no coords
```
The **alias table is consulted before the coordinate test on purpose.** Tokens like `CENTCOM` *do* carry a
crude region centroid in the source data. Take the coordinate branch first and the card renders a bare
"CENTCOM" sitting on a point that implies a precision the source never gave. A combatant command is not a
coordinate. (41 records; see `git/data/geo-aliases.json`.)

---

## 5. Layers on the globe

All seven record layers, plus the non-record layers. Colour is no longer per-source: **D-076** collapsed the
map to two hues — every national record marker is amber `#FFB000`, every folder/cluster is cyan `#99CCFF`
(institutions keep putty). The per-source palette this table used to carry is retired.

| Layer | Source | Colour |
|---|---|---|
| war.gov | `git/data/uap-wargov.geojson` | marker amber `#FFB000` |
| Blue Book | `uap-bluebook.geojson` | marker amber `#FFB000` |
| GEIPAN | `uap-geipan.geojson` | marker amber `#FFB000` |
| Canada LAC | `uap-canada.geojson` | marker amber `#FFB000` |
| Italy AM | `uap-italy.geojson` | marker amber `#FFB000` |
| UK TNA | `uap-uk.geojson` | marker amber `#FFB000` |
| Chile SEFAA | `uap-chile.geojson` | marker amber `#FFB000` |
| Folders / clusters | nation blobs, source folders, ocean folders | cyan `#99CCFF` (D-076) |
| Institutions | `institutions.geojson` | putty `#C7BFA9` |
| Regions (boundaries) | `git/data/boundaries/*.geojson` | selected **theme green `#78C39A`** fill + fine polyline ring outline; siblings gray (D-023 note / green-region change) |

Layers are **lazy** — a source's pins load on first use (a finder pill, or a fly-to that needs them).
Basemap is Stadia Alidade Smooth Dark; the app is dark-first and pins `isDark = true`.

### Region drill-down (`vegavault.js`, `vvFocusedCountry`)
Boundary fills are draped on terrain, so polygon outlines don't render — the fine outline is a **clamped
polyline ring trace** per feature (the same workaround the legacy FIPS engine uses). Navigation is
**depth-follows-focus** (fcATLAS parity): a bare-globe click on a country from the world view opens the
**country** card and shows its pickable US/FR subregion boundaries; a second click inside the already-focused
country drills to the state/département. Deep links still land at any depth directly. Off-world region cards
(`GEO-OW-*`) clear the boundary layers and fly home (their records carry the orbit/Moon animation).

### Offworld records (`space.js` → `window.VVSpace`)
20 war.gov records happen off Earth, so they get no ground pin — they get an **honest destination** instead:
7 orbital records draw their mission orbit (SGP4 via satellite.js, from authored historical elements — the
card says *illustrative*), and 13 lunar records fly to the Moon at its live ephemeris position.
`exitSpaceMode()` must be called when navigating anywhere else; the hooks are in `showUapScene` and
`showRegionScene`.

### Sea records (`marine.js` → `window.VVMarine`)
A sea record's honest location is a **basin**, not a point. Selecting one shades the actual named water body
(Natural Earth `ne_10m_geography_marine_polys`, 296 features, point-in-polygon) — showing the coarse truth
rather than letting a centroid imply precision. The gazetteer is ~1 MB and loads **only** when a sea record
is opened.

---

## 6. Data flow, end to end

```
 raw sources                 build scripts              published data              runtime
─────────────               ──────────────             ───────────────             ─────────
dataSets/sources/    ──►    scripts/build-*.mjs   ──►  git/data/*.json      ──►  finder pills, globe pins
  (zexiro mirror,           (+ crosswalk freeze,       git/data/*.geojson         (lazy fetch)
   GEIPAN export,            geo-enrich, PIP)
   LAC mirror, …)                 │
                                  └──►  scripts/push-*-to-supabase.mjs ──► Supabase  ──► CARDS (on demand)
                                                                            uap_records   ARCHIVIST chat
                                                                            regions       region dashboards
                                                                            institutions
```

**Two consumers, two paths, on purpose:**
- **Cards + chat + region stats** read **Supabase** (per-entity lookups, aggregates, tool queries).
- **Globe pins + finder lists** read **static JSON/GeoJSON** (bulk, cacheable, no round trip per pin).

They must agree. If you change a record's classification in a build script, **you have to push it to Supabase
too**, or the card will disagree with the pin. (This bit us once: a Blue Book domain fix changed 4 records in
the files, and the DB kept saying `sea` until it was resynced.)

---

## 7. Supabase

Project **uap-atlas** `sdrueohedxvmagtrfmfd` (us-west-1).

| Object | Rows | Purpose |
|---|---|---|
| `uap_records` | live | every record from the seven shipped sources; the card + chat source of truth. **Do not hardcode the total here** — the Catalog card reads `vw_region_dashboard`, which is the one authority (D-078). |
| `regions` | 168 | world / countries / subregions, with names (mirrors `regions.json` — D-019) |
| `institutions` | 145 | organisations & programmes; **+ Google Places columns** `address/phone/maps_url/place_id/business_status` (D-024, migration record 010) |
| `chat_messages` | — | ARCHIVIST conversation history |
| `vw_region_dashboard` | view | per-region rollups (by source / domain / decade), `security_invoker` |

**The `institutions` table + `seed_institutions` RPC DDL live on the DB, not in the repo** — the repo files
under `supabase/migrations/` are RECORDS of what was applied via the Supabase MCP (the live DB is the
authority; RUNBOOK §5). Query `pg_get_functiondef` / `list_tables` for the real shape.

**Security posture (apply this to EVERY new table):** RLS alone is *not* enough — Postgres default grants make
a new table anon-writable. You must also `REVOKE INSERT/UPDATE/DELETE FROM anon, authenticated`. Anon gets
SELECT only, and prefers views. Seed scripts use a **grant → seed → revoke** lifecycle and leave the grants
revoked. The anon key is embedded in the client — that is normal and safe *only because* of the revokes.

### ARCHIVIST (the chat)
`supabase/functions/chat-agent` — a tool-using Claude agent (model `claude-sonnet-5`). It answers from the
**live database**, never from memory: tools are `search_records`, `count_records`, `region_stats`,
`search_institutions`. Streams NDJSON (`{type:'phase'|'text'|'done'|'error'}`). Requires the
`ANTHROPIC_API_KEY` secret; without it, it returns an honest 503 instead of pretending.

---

## 8. Repo layout

The **whole working tree is versioned** (`gitlab.com/teluric/vegavault`). `git/` is not a nested repo — it is
simply the directory Netlify publishes: the deploy CLI runs from `git/`, whose `netlify.toml` says
`publish = "."`. Edit anywhere in the tree; deploy from `git/`.

**Deliberately excluded** (`.gitignore`):
- `dataSets/sources/pursue-ufo-files/` and `uap-disclosure-archive/` — *other people's repos*, cloned locally as
  build inputs. Vendoring them would commit a broken gitlink; cloning them is a RUNBOOK step.
- Raw media. Builders read it locally and emit small JSON/GeoJSON into `git/data/`, which **is** committed.

---

## 9. Where to look for what

| I want to… | Go to |
|---|---|
| change what a card shows | `wiki-folder/tiddlers/$__custom_parent-message-handler.tid` → `normalizeRow` / `cardBody` |
| change card styling | `wiki-folder/tiddlers/$__custom_stylesheet_vegavault.tid` (search `vv-card`) |
| change globe behaviour on select | `git/vegavault.js` → `showUapScene` / `showRegionScene` / `flyToGislink` |
| add/adjust a data source | `scripts/build-<source>-data.mjs`, then push to Supabase. See [DATA.md](DATA.md) |
| change what the chat can do | `supabase/functions/chat-agent/index.ts` (tools + system prompt) |
| change the finder pills | `wiki-folder/tiddlers/$__custom_uap-finder-handler.tid`, `…region-pills.tid` |
| understand a weird decision | [DECISIONS.md](DECISIONS.md) |
