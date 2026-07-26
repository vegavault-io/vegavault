# Normalized Records Dashboard — Build Spec (VegaVault / `uap`)

> **HISTORICAL — written 2026-07-12, implemented, superseded.** It describes a five-source corpus that
> included the Larry Hatch *U* database. **Hatch was removed from the product on 2026-07-14** (migration
> `004_remove_hatch_hide_geipan`) and Canada, Italy, UK and Chile shipped afterwards. The source table below
> is corrected to what ships; the body is left as written, as the record of how the dashboard was built.
> For the current corpus: the Catalog card (`vw_region_dashboard`) is the one authority — see D-078.

> Handoff for a Claude Code session. Self-contained — no prior context needed. Supersedes the scratch notes `DATA_FIELDS.md` and `CANONICAL_DASHBOARD_SCHEMA.md`.

## 0. Project context

Vanilla-JS static site, **no bundler / no build step for the frontend** — Netlify publishes `git/` as-is (`git/netlify.toml`: `command=""`, `skip_processing=true`). Main app is `git/vegavault.js` (classic script, `window.viewer` is the Cesium globe). The wiki (`git/vegavaultwiki.html`, source in `wiki-folder/tiddlers/`) runs in an iframe and talks to the parent via `postMessage` (see `$__custom_parent-message-handler.tid` and `flyToGislink()` in `vegavault.js`).

**Where records live** — each source builds two files; **read the `.json` (rich, keyed by `gislink`)**, not the `.geojson` (thin map pins):

| Source key | Rich file | Records | What it is |
|---|---|---|---|
| `war-gov` | `git/data/uap-wargov.json` | 222 | war.gov / PURSUE (DoD/AARO releases) |
| `blue-book` | `git/data/uap-bluebook.json` | 553 | USAF Project Blue Book unknowns |
| `geipan` | `git/data/uap-geipan.json` | 1,120 | GEIPAN / CNES (France) — classes C+D only since 2026-07-15 |
| `canada-lac` | `git/data/uap-canada.json` | 2,357 | Library & Archives Canada "Canada's UFOs" |
| `italy-am` | `git/data/uap-italy.json` | 459 | Aeronautica Militare (Italy) |
| `uk-tna` | `git/data/uap-uk.json` | 456 | UK MoD via The National Archives |
| `chile-sefaa` | `git/data/uap-chile.json` | 252 | SEFAA / DGAC (Chile) — "Relato" class only (D-034) |
| `institutions` | `git/data/institutions-rows.json` | 145 | UAP orgs/programs (not sightings) |

Each `.json` is `{ _meta:{…}, records:{ <gislink>: {…} } }` — iterate `Object.values(records)`. Hatch is 10 shards; concat them. GEIPAN keeps `agency`/`domain`/`license`/`classGloss`/`caseUrlPrefix` at the **`_meta`** level (constant per source), so pass `_meta` into the mapper.

## 1. Goal

One normalized dashboard listing **every record from all five sources** in a single field schema. Most prominent element = a **thumbnail + title that link to the actual source record**. There is **no air/sea/space/lunar "type" column** — environment is carried by `location` (display) plus a hidden `env` tag (map/filter logic only).

## 2. Canonical fields

| Display name | key | Notes |
|---|---|---|
| Thumbnail | `thumbnail` | image URL when available, else format icon; links to `sourceUrl` |
| External ID | `externalId` | the source's own record id, split out of the title (§4a) |
| Title | `title` | clean description only — ID/prefix stripped (§4a) |
| Source | `source` + `sourceUrl` | display label, rendered as a link to the source record (§4b) |
| Location | `location` | geographic string with graceful fallback (§4d) |
| *(hidden)* | `env` | `surface` \| `sea` \| `earth-orbit` \| `lunar` \| `offworld` \| `non-geo` — **not displayed**; drives map + filters |
| Date of incident | `incidentDate` | `eventDate`; may be null |
| Date of report | `reportDate` | war.gov only today; blank elsewhere (§4e) |
| Summary | `summary` | narrative text |
| Agency | `agency` | |
| Coordinates | `lat` / `lng` | null for offworld/unlocated — never invent |
| Detail | `detail` | optional source-specific extra (class/credibility/status) |
| *(internal)* | `id` | `gislink` — internal key for the in-app "open on globe" action, **not** the External ID |

## 3. Source → canonical crosswalk

| Canonical | `war-gov` | `blue-book` | `geipan` | `hatch-u` | `institutions` |
|---|---|---|---|---|---|
| `id` | `gislink` | `gislink` | `gislink` | `gislink` | `gislink` |
| `externalId` | split from `title` | `#`+`sourceRecordId` | `sourceRecordId` | `#`+`sourceRecordId` | — |
| `title` | split from `title` | strip prefix | strip prefix | strip suffix | `name` |
| `sourceUrl` | `sourceUrl` | `sourceUrl` (the case's NARA catalog entry; series page when `naraMatch:'series'`) | `caseUrlPrefix`(_meta)+`sourceRecordId` | `sourceUrl` | `url` |
| `thumbnail` | `modal_image`* ‖ icon | icon | icon | icon | icon |
| `source` | ⟨War.gov⟩ | ⟨Blue Book⟩ | ⟨GEIPAN⟩ | ⟨Hatch⟩ | ⟨Institutions⟩ |
| `location`/`env` | §4d | §4d | §4d | §4d | `region_code`/`surface` |
| `incidentDate` | `eventDate` | `eventDate` | `eventDate` | `eventDate` | — |
| `reportDate` | `releaseDate` | — | — | — | — |
| `summary` | `summary` | `summary` | `summary` | `description` | `blurb` |
| `agency` | `agency` | `agency` | `agency`(_meta) | `agency` | `parent_org` |
| `lat`/`lng` | `lat`/`lng` | `lat`/`lng` | `lat`/`lng` | `lat`/`lng` | `lat`/`lng` |
| `detail` | `redaction` | `classification` | `classCode`(+`classGloss`) | `credibility`/`strangeness` | `status` |

`*` = requires a build change (§5.1). `⟨…⟩` = literal. `‖` = fallback.

## 4. Field rules (the non-obvious ones)

### 4a. External ID + Title split (titles are `<id>, <description>` combos from each source's naming)
- `war-gov`: `title` = `DOW-UAP-PR050, "4 UAP Formation Iran…"` → `externalId` = text before first `, "`; `title` = the quoted description (unquoted).
- `blue-book`: `sourceRecordId` = `blue_book:12` → `externalId` = `Blue Book #12`; `title` = strip leading `USAF Blue Book case #\d+ — `.
- `geipan`: `sourceRecordId` = `1937-01-01656` → `externalId` = `GEIPAN 1937-01-01656`; `title` = strip leading `GEIPAN \S+ — `.
- `hatch-u`: `externalId` = `Hatch #<sourceRecordId>`; `title` = strip trailing ` — Hatch #\d+`.
- `institutions`: no external id; `title` = `name`.

### 4b. Source link (the record's real page)
`war-gov` → `sourceUrl` (already the war.gov medialink PDF for docs / DVIDS URL for videos). `blue-book` → `sourceUrl` (since 2026-07-14 this is the case's own NARA catalog entry, `catalog.archives.gov/id/<naId>`; unmatched cases carry the sanitized-series page with `naraMatch:'series'` and the card adds an honest note; the NICAP list moved to `indexUrl`). `geipan` → `_meta.caseUrlPrefix` + `sourceRecordId` (`https://www.cnes-geipan.fr/fr/cas/<id>`). `hatch-u` → `sourceUrl` (repo-level, not per-record). `institutions` → `url`. Always also expose the in-app action via `id`/`gislink` (§7).

### 4c. Thumbnail
Prefer a real image: `war-gov` `modal_image` (war.gov-hosted thumbnail). Otherwise render a **format icon** by `recordType`: document / image / video / case / institution. Thumbnail (image or icon) links to `sourceUrl`.

> **BUILT, BUT IMAGES ARE BLOCKED AT SOURCE (2026-07-13).** `modal_image` is now carried through the WGV build (§5.1 done — 136 of 222 records have one, stored as `thumbnail`). They still cannot be *displayed*: war.gov sits behind Akamai, which refuses us three ways over — a cross-site `<img>` hotlink returns an HTML 403 that the browser then blocks (`ERR_BLOCKED_BY_ORB`); a Netlify rewrite proxy is 403'd because the fetch leaves a datacenter IP; and even direct fetches get IP-blocked after a short burst (the PDF `sourceUrl` starts 403ing too). So the dashboard renders a **format icon for every row** and keeps the thumbnail URLs in the data as provenance. `REMOTE_THUMBS` in `dashboard.js` flips it back on — but only self-hosting the 136 images actually fixes it, which collides with the standing "never commit media" rule and needs a call (a bucket/CDN is the clean answer). Links to the source records are unaffected: those are top-level navigations from a real browser, which Akamai serves normally.

### 4d. Location + hidden `env` tag (Type column is gone; this replaces it)
Resolve in order, set both the display string and the machine tag:
1. `domain==='space'` → `env:'earth-orbit'`, `location:'Earth orbit'`, coords null.
2. `domain==='lunar'` → `env:'lunar'`, `location:'Lunar'`, coords null.
3. `domain==='sea'` (or location reads "over water") → `env:'sea'`; `location` = **named body of water** from the marine gazetteer at (lat,lng) (§5.2), else `'Open water'`.
4. has land coords **and** a geographic `locationName` → `env:'surface'`, `location = locationName`.
5. `locationName` is non-geographic (e.g. `CENTCOM`, a command/agency) → run the geo-alias lookup (§5.3): if it resolves to a region, use that geography (`env:'surface'`); else `env:'non-geo'`, `location` = the categorical label (e.g. `U.S. Central Command (AOR)`).
6. nothing → `env:'non-geo'`, `location` = agency/institution fallback or `'—'`.

The `env` tag is **not shown**. It drives the map (sea→shade polygon; earth-orbit/lunar→the offworld/orbit view in `CESIUM_SPACE_ORBIT_MOON_HANDOFF.md`; surface→pin) and dashboard filters.

### 4e. Dates
`incidentDate` = `eventDate` (always "date of incident"). `reportDate` = war.gov `releaseDate` only; the other sources have no report date in the data — leave blank (don't fabricate).

## 5. New data dependencies (these need building — not in the data today)

1. **Thumbnails:** extend `scripts/build-uap-data.mjs` (war.gov builder) to carry `modal_image` (and `dvids_video_id`) from `dataSets/sources/uap-disclosure-archive/raw/records.json` into each `uap-wargov.json` record as `thumbnail`. Other sources have no per-record images → icons.
2. **Marine gazetteer:** a `git/data/marine.geojson` of named seas/oceans with polygons (source: Natural Earth `ne_10m_geography_marine_polys` or IHO Sea Areas). Resolve sea records by point-in-polygon (at build time or runtime) to get the water-body name + a polygon to shade on the globe.
3. **Geo-alias lookup:** a small `git/data/geo-aliases.json` mapping non-geographic tokens (`CENTCOM`, other AOR/agency strings found in `locationName`) → either a geographic region/centroid or a categorical display label. Drives §4d step 5.
4. **Report date:** only `war-gov` has one. If report dates are wanted for other sources, they must be sourced upstream first.

Enumerate the actual non-geographic `locationName` values before building the alias table:
```
node -e 'const fs=require("fs");const s=new Set();for(const f of ["uap-wargov","uap-bluebook"]){Object.values(JSON.parse(fs.readFileSync("git/data/"+f+".json")).records).forEach(r=>{if(r.locationName&&r.lat==null)s.add(r.locationName)})};console.log([...s].join("\n"))'
```

## 6. Normalizer (drop-in adapter)

```js
const SOURCE_LABEL = { 'war-gov':'War.gov','blue-book':'Blue Book',geipan:'GEIPAN','hatch-u':'Hatch',institutions:'Institutions' };

function splitTitle(src, r){
  if(src==='war-gov'){const m=(r.title||'').match(/^(.*?),\s*"(.*)"\s*$/);return m?{externalId:m[1],title:m[2]}:{externalId:null,title:r.title};}
  if(src==='blue-book')return {externalId:'Blue Book #'+String(r.sourceRecordId||'').split(':').pop(),title:(r.title||'').replace(/^USAF Blue Book case #\d+\s*—\s*/,'')};
  if(src==='geipan')return {externalId:'GEIPAN '+r.sourceRecordId,title:(r.title||'').replace(/^GEIPAN \S+\s*—\s*/,'')};
  if(src==='hatch-u')return {externalId:'Hatch #'+r.sourceRecordId,title:(r.title||'').replace(/\s*—\s*Hatch #\d+$/,'')};
  return {externalId:null,title:r.title||r.name};
}

function resolveLocation(r, geoAliases, marineLookup){
  if(r.domain==='space') return {env:'earth-orbit',location:'Earth orbit',lat:null,lng:null};
  if(r.domain==='lunar') return {env:'lunar',location:'Lunar',lat:null,lng:null};
  if(r.domain==='sea'||/over water/i.test(r.locationName||''))
    return {env:'sea',location:(marineLookup&&marineLookup(r.lat,r.lng))||'Open water',lat:r.lat??null,lng:r.lng??null};
  if(r.lat!=null && r.locationName) return {env:'surface',location:r.locationName,lat:r.lat,lng:r.lng};
  const alias=geoAliases&&geoAliases[r.locationName];
  if(alias&&alias.lat!=null) return {env:'surface',location:alias.label||r.locationName,lat:alias.lat,lng:alias.lng};
  if(alias) return {env:'non-geo',location:alias.label,lat:null,lng:null};
  return {env:'non-geo',location:r.locationName||r.agency||r.parent_org||'—',lat:r.lat??null,lng:r.lng??null};
}

function normalize(src, r, meta={}, geoAliases={}, marineLookup=null){
  const {externalId,title}=splitTitle(src,r);
  const loc=resolveLocation(r,geoAliases,marineLookup);
  return {
    id:           r.gislink,
    externalId,
    title,
    source:       SOURCE_LABEL[src]||src,
    sourceUrl:    r.sourceUrl || r.naraUrl || (meta.caseUrlPrefix&&r.sourceRecordId?meta.caseUrlPrefix+r.sourceRecordId:null) || r.url || null,
    thumbnail:    r.thumbnail || r.modal_image || null,     // else UI shows a format icon
    location:     loc.location,
    env:          loc.env,
    lat:          loc.lat,
    lng:          loc.lng,
    incidentDate: r.eventDate || null,
    reportDate:   r.releaseDate || null,
    summary:      r.summary || r.description || r.blurb || null,
    agency:       r.agency || meta.agency || r.parent_org || null,
    detail:       r.classification || (r.classCode?'class '+r.classCode:null) || (r.credibility!=null?`cred ${r.credibility} · str ${r.strangeness}`:null) || r.status || (r.redaction==='TRUE'?'redacted':null) || null,
  };
}
```

## 7. Integration

- **Load:** fetch the five `.json` files, `Object.values(records)`, run each through `normalize(src, r, _meta, geoAliases, marineLookup)`. Hatch = concat 10 shards.
- **Row action = source link** (thumbnail + title → `sourceUrl`, open in new tab). Secondary "open on globe" → post `{type:'flyto', gislink:id}` to the parent so `flyToGislink()` runs (matches the existing wiki→parent pattern); for offworld `env` this triggers the orbit/Moon behavior in `CESIUM_SPACE_ORBIT_MOON_HANDOFF.md`.
- **Where it lives:** a new standalone view — `git/dashboard.html` (loaded like the other static pages) or a new wiki tiddler. Do **not** reuse the Supabase region dashboard (`$__custom_vega-dashboard.tid`, `vw_region_dashboard`); this reads the flat files directly.
- **Filters:** Source, `env`, decade/`incidentDate`, has-coordinates. Search over `title` + `location` + `summary` + `externalId`.
- **Style:** match the app (dark, `Chakra Petch`/`IBM Plex Mono`, amber `#FFB000` accent). Reserve the domain colors (air `#FFB000`, sea `#99CCFF`, space `#9C9CFF`, lunar `#C7BFA9`) for the **map**, not dashboard chrome.

## 8. Acceptance

- Every record from all five sources appears as one normalized row; counts match §0.
- Thumbnail/title links open the correct source record; war.gov thumbnails show where `modal_image` exists, icons otherwise.
- No air/sea/space/lunar column; offworld rows read "Earth orbit"/"Lunar" in Location and carry the right hidden `env`.
- Incident date and (war.gov) report date are distinct, correctly labeled.
- `CENTCOM`-type tokens resolve via the alias table or show a categorical label — never a bare meaningless string.
- Sea rows name their body of water and shade its polygon on the globe.
```
