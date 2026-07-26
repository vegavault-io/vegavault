# Compliance

Policy for content rights, licensing, attribution, funding, and the repositories.
Other documents cite this file; they do not restate it. Decision history: [docs/DECISIONS.md](docs/DECISIONS.md)
(D-018 scope, D-030 content posture, D-032 translations, D-034 Chile, D-043 thumbnails, D-070 public repo).
Not legal advice; run data questions past an IP attorney and funding past a CPA. Terms checked July 2026;
verify live before relying on any line (§10).

## 1. Model

Non-commercial, open-source. No ads, no sales, no revenue. Running costs are covered by optional
donations through Open Collective, fiscally hosted by the Open Source Collective (a 501(c)(6) nonprofit).
Teluric LLC is a liability shield, not a monetization vehicle.

Donations are not tax-deductible. Never describe them as tax-deductible or imply 501(c)(3) status.
Frame any ask as "support this open-source project."

## 2. Content policy

Record cards can expand to show the text of the underlying record, attributed and deep-linked to the
source. Text is stored in Supabase and rendered per record. Non-English sources (GEIPAN, Italy, Chile)
default to a VegaVault English translation, labeled as a translation (`body_long_en`), with the source's
original text one toggle away.

Every source is classified into a rights bucket at intake:

| Bucket | Basis | Treatment |
|---|---|---|
| **A. Public domain** | 17 U.S.C. §105, or copyright expired by age | Verbatim, no permission required |
| **B. Openly licensed** | An open licence whose terms are met | Verbatim under the licence, with its required notice |
| **C. Rights-reserved public records** | Foreign government records with no §105 equivalent and no open licence | Verbatim as the source's attributed content, non-commercial fair-use rationale, source copyright acknowledged, removable on request (§3) |

Bucket C rationale, recorded once: the project is non-commercial with no market harm; every card names
and deep-links its source; facts (dates, places, classifications) are not copyrightable; the datasets are
already publicly mirrored elsewhere; text is displayed one record at a time in the app. Site terms of use
govern site access, not the records themselves.

Classification rule for new sources: US government → A; explicit open licence → B; foreign government or
rights-unstated public record → C. Copyleft licences (CC BY-SA and similar) are met by licence compliance
(attribution, ShareAlike), never by the takedown posture.

Standing rules:

- Source PDFs, images, and video are not re-hosted, with two recorded exceptions: the 252 shipped Chile
  SEFAA case PDFs (public Supabase bucket, D-045, a documented risk-tolerance call taken because roughly
  69% of SEFAA's own links 404), and the UK TNA page images, which sit in a private bucket behind
  short-lived per-reader signed URLs while a licence enquiry is open (§9). Thumbnails: public-domain
  sources hotlink the source's own host; rights-reserved records held locally get a degraded derivative
  teaser of 50 KB or less; everything else gets a placeholder (D-043).
- Bulk archives, rights-reserved body text, and secrets stay out of the public repository (§6).
- Record scope: unexplained and insufficient-data dispositions only; sources with no disposition
  classification are carried in full (D-018).

## 3. Takedown

Rights contact: **team@vegavault.io**, published in the app's About modal and Terms, and nowhere else;
do not repeat takedown wording per card or across the UI. On a valid request: remove or restrict that
source's text (fall back to facts plus deep link), then log the action in DECISIONS.md and the source
register. No pre-clearance permission emails are sent (D-030).

Private databases (NUFORC, MUFON, Enigma) are outside this posture: they require written consent before
any ingestion.

## 4. Per-source obligations

Counts and acquisition detail live in [dataSets/SOURCES.md](dataSets/SOURCES.md). Obligations carried on
every card, via the source pill tooltip unless noted (D-022):

| Source | Bucket | Obligations |
|---|---|---|
| war.gov / PURSUE | A | Originating-agency credit; no implied endorsement (one general statement in Terms and About, not per card) |
| Project Blue Book | A | NARA courtesy credit; NICAP credited as index and geocoding source |
| GEIPAN / CNES | C | CNES notice verbatim: « ce document est extrait du site Internet GEIPAN. Informations protégées - Tous droits réservés © CNES (année) »; deep link every card; C+D classes only (editorial scope, D-018) |
| Canada LAC | A (records ≤1975, Crown term expired) / C (later) | LAC courtesy credit; bucket carried per record in `license` |
| Italy AM | C | Deep link each case's own PDF |
| UK TNA | B (OGL v3.0; catalogue metadata and transcribed written content) | Attribution sentence carried per body: "Contains public sector information licensed under the Open Government Licence v3.0". Page images are excluded from OGL by TNA's Discovery carve-out and are never republished: the 3 held images sit watermarked in a private bucket behind per-reader signed URLs while a licence enquiry is open (§9) |
| Chile SEFAA | C | Deep link each case PDF; "Relato" class only (D-034) |
| Institutions (145) | Wikipedia CC BY-SA 4.0, pending re-source to AARO HRR Vol I (public domain) | Until re-sourced: attribute Wikipedia and carry ShareAlike, or rewrite. Copyleft is a licence obligation, not a takedown case |
| Nominatim geocoding | ODbL | "Geocoding © OpenStreetMap contributors" in card provenance and credits |

## 5. Software and services

| Component | Licence / tier | Obligation |
|---|---|---|
| CesiumJS | Apache-2.0 | Keep licence notice |
| Cesium ion assets | Community tier (non-commercial) | Keep on-screen ion credits visible |
| Stadia Maps tiles | Free tier (non-commercial) | Map attribution line (§7) |
| OpenStreetMap / OpenMapTiles | ODbL | Visible map attribution with osm.org/copyright link |
| Supabase, Netlify | Free tiers, commercial permitted | None; anon key is public by design |
| TiddlyWiki | BSD 3-Clause | Keep notice |
| Split.js, supabase-js | MIT / Apache-2.0 | Keep notices |
| Lucide | ISC | Keep notice |
| Chakra Petch, IBM Plex Mono | SIL OFL 1.1 | Keep notice; never distribute fonts alone |
| "Eurostile" | CSS fallback name only | Never bundle a font file |
| DVIDS | US Gov public domain | No implied DoD endorsement |

## 6. Repository policy

- Private repo: GitLab (`teluric/vegavault`), full history, the deploy source.
- Public repo: [github.com/vegavault-io/vegavault](https://github.com/vegavault-io/vegavault), a squashed
  snapshot of `main` with no commit history, refreshed manually at each promotion (D-070).
- Excluded from the public tree, by path:
  `dataSets/sources/geipan/` (the `export_cas_*.xlsx` snapshots carry the © CNES `Détails` and
  `Témoignage associé` narrative columns for the whole catalogue, including the A/B classes D-018
  drops), `dataSets/sources/italy-am/text/`, `dataSets/sources/hatch/` (the dropped Larry Hatch
  compilation, which also embeds third-party personal email addresses), `scripts/cache/google-places/`,
  `scripts/cache/wikipedia-summaries/`, `git/thumbnails/teasers/` (1,098 degraded derivatives of
  bucket-C records: 846 post-1975 Canada LAC under Crown copyright, 252 Chile SEFAA rights-unstated),
  `docs/PERMISSION_EMAILS.md`. Never push the private history or these paths to GitHub.
- In scope despite sitting inside an excluded directory: `dataSets/sources/italy-am/curated-cases.json`
  and `pdf-manifest.json` (facts plus VegaVault's own English summaries and public URLs; the same
  summaries already ship in `git/data/uap-italy.json`). Prune by path, not by parent directory.
  `git/thumbnails/wargov/`, `git/thumbnails/ph/` and the root placeholder SVGs publish: US Government
  public domain and our own synthetic artwork.
- **The exclusion list is dated to the tree it was written against.** Before each refresh, diff the
  paths added since the last published snapshot and classify every new bucket on its own terms.
  Absence from this list is not clearance. (The 2026-07-26 refresh found five categories created after
  the list was written, one of which was rights-reserved.)
- No script that automates an authenticated session against a third party's service, and no file that
  hardcodes a path to a browser profile, cookie jar, or credential store, is ever published or
  committed, whether or not git currently tracks it.
- Card-body packs: rights-reserved source text (GEIPAN/CNES, Italy AM, Chile SEFAA, post-1975 Canada,
  and the translation pack) is DB-only and gitignored. Public-domain packs (Blue Book, Canada 1975 and
  earlier), OGL transcriptions (UK TNA, attribution footer per body) and VegaVault-authored packs are
  committed. Record summaries under `dataSets/uap/summaries/` are VegaVault-authored English
  distillations, not source text, and are committed for every source; the identical text already ships
  publicly in `git/data/uap-*.json`.
- Code licence: MIT ([LICENSE](LICENSE), with a scope note excluding data). Data carries per-source terms (§4).
- New Supabase tables need explicit REVOKE for anon and authenticated; RLS alone leaves default grants.

## 7. In-app attribution checklist

- Map line: "Map tiles by Stadia Maps. Data by OpenStreetMap, under ODbL." plus "© OpenMapTiles" and a
  link to osm.org/copyright.
- Cesium ion credit container visible.
- Per-source notices ride the source pill tooltip (D-022): CNES notice, OGL sentence.
- About/credits: agency credit and the no-endorsement statement.
- Funding link reads "support"; never "tax-deductible."

## 8. Funding

Open Collective under the Open Source Collective fiscal host: public ledger, roughly 10% fee, hosting and
API bills reimbursed as expenses. GitHub Sponsors can route into it. Teluric may invoice the Collective
for real costs (invoices are income; 1099 over $600). Setup steps: [docs/OPENCOLLECTIVE_ONBOARDING.md](docs/OPENCOLLECTIVE_ONBOARDING.md).

Met prerequisites: OSI licence (MIT), restricted data excluded from the public repo. Open prerequisite:
OSC prefers an org-owned repo with 2 or more admins; `vegavault-io` is a user account (§9).

## 9. Known gaps

Tracked in [docs/CHANGELOG.md](docs/CHANGELOG.md) under Open.

| Gap | Severity | State |
|---|---|---|
| ~~`uap_records` is bulk-readable with the public anon key, including body-text columns of rights-reserved sources~~ | ~~High~~ FIXED 2026-07-24 (D-072) | `body_long`/`body_long_en` revoked from anon/authenticated (column grant); bodies served only through the single-record `get_record_body` RPC; client seam switched. Verified live: anon `?select=body_long` and the same via `visible_uap_records` both 401; card facts 200; RPC 200. Per-record delivery is now enforced, not just claimed. |
| Cesium ion token not domain-restricted | Medium | Owner action in the ion dashboard |
| UK TNA page images held while the licence enquiry is unanswered | Medium | 3 images of UK-0117 in the private `uk-tna` bucket, watermarked, served only through short-lived signed URLs. TNA's copyright page excludes "images downloaded from our Discovery service" from its permissions. Resolve the enquiry or delete the objects. `scripts/fetch-uk-images.mjs` and `supabase/migrations/2026-07-21-001-uk-page-images.sql` are withheld from the public tree until it resolves. |
| chat-agent is unauthenticated (`verify_jwt` off, CORS `*`) and rate-limited only by a per-isolate in-memory IP map | Medium | Fronts a paid model API; its own comment calls the limit "a speed bump for abuse, not a ledger". The endpoint and its source are already public. Move to a durable counter. |
| Institution blurbs derive from Wikipedia CC BY-SA without carried attribution | Medium | Finish the AARO HRR re-source, or attribute plus ShareAlike |
| GitHub account is a user account, not an org | Low | Convert before the OSC application (Settings → Organizations → Transform) |
| GEIPAN EU sui-generis database right | Accepted | Residual exposure documented in D-030; managed by §3 |

## 10. Reference links

- Cesium ion: cesium.com/legal/terms-of-service · cesium.com/learn/ion/content-usage-and-attribution-guide
- Stadia Maps: stadiamaps.com/terms-of-service · docs.stadiamaps.com/attribution
- OSM attribution: osmfoundation.org/wiki/Licence/Attribution_Guidelines · openstreetmap.org/copyright
- GEIPAN legal notice: cnes-geipan.fr/en/mentions_legales
- EU database directive 96/9/EC: eur-lex.europa.eu/eli/dir/1996/9/oj
- Open Source Collective: docs.oscollective.org
- Supabase: supabase.com/terms · Netlify: netlify.com/legal/acceptable-use-policy
