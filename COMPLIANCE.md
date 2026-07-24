# VegaVault — Compliance & Licensing

> **Not legal advice** — an informational inventory to brief a professional. **Model: a non-commercial, open-source project.** The app is **not monetized** (no ads, no sales, no revenue to any for-profit entity); running costs are covered by **optional donations to a fiscal host — Open Collective, hosted by the Open Source Collective (a 501(c)(6) nonprofit)** — which holds the funds and pays the bills. Currently a **pre-launch proof-of-concept (~2 users)**. **Content posture (2026-07-17):** VegaVault shows the *actual text of the public records it indexes* — most public-domain, the remainder rights-reserved but reproduced under a non-commercial, educational, source-attributed, deep-linked **notice-and-takedown** posture (§0.5). We do **not** send pre-clearance permission emails; rights-holders can reach **team@vegavault.io** and we act on request. Run the data questions past an **IP attorney** and the funding past a **CPA**. Terms checked July 2026 — verify live (§9).

---

## 0. The model (and what it resolves)

VegaVault is **non-commercial and open-source**. Costs are covered by **optional donations to Open Collective (Open Source Collective fiscal host, 501(c)(6))**, which holds the money and reimburses hosting/API bills — funds **never become for-profit revenue**. Teluric LLC exists only as a **liability/privacy shield**, not a monetization vehicle. Current stage: **pre-launch POC (~2 users)**.

**Because the project is genuinely non-commercial and OSC-funded:**
- ✅ **The non-commercial free tiers now apply** — Cesium ion Community and Stadia's free tier are for non-commercial use, which fits (confirm eligibility / OSS-nonprofit terms with each).
- ✅ **The for-profit "soliciting donations" tax + labeling problem is gone** — money goes to a nonprofit host, not the LLC.

**What still needs care:**
- ⚠️ **Don't call OSC donations "tax-deductible"** — OSC is 501(c)(6), not a 501(c)(3) charity. Frame as *"support this open-source project."*
- ⚠️ **Keep the bulk data archives + secrets OUT of the public repo.** Showing records in the *app* is the posture (§0.5); committing the entire scraped corpus into an OSS repo is a separate, avoidable redistribution act. Domain-restrict the Cesium ion token + confirm Supabase RLS before the repo goes public.
- ⚠️ **Rights-reserved sources (GEIPAN/CNES, Italy AM, modern foreign records) are reproduced under fair-use + notice-and-takedown, with copyright acknowledged — not relabelled as public-domain** (§0.5, §4). The residual EU database-right exposure on GEIPAN is an accepted, documented risk handled reactively via **team@vegavault.io**.
- ⚠️ **Attribution obligations** (§5).

---

## 0.5 Content posture — actual text of public records, notice-and-takedown

**What VegaVault does.** Every record card can expand to show the **actual text of the underlying public record** (the collapsed "paper" panel), presented as **the original source's content**, with the **source named and deep-linked**. The record text lives in the app's database (Supabase), **not in the public code repository**, and is surfaced **one record at a time, on demand** when a user opens that specific card — there is no bulk export, bulk download, or public copy of the corpus. VegaVault does not pass these off as its own writing — it is an indexed, mapped reading room over records that are already public, a larger and better-organized subset of what public mirrors already host. Corrections are welcomed through the in-app issue flow; in effect this is a private study collection opened for the world to improve.

**Why this is a sound basis (documented reasoning).** These are **public records** — governments and public archives publish them *as* public records for public use. "Publicly accessible" and "public domain" are distinct, though, so the posture is **source-by-source**, not one blanket claim:

- **US federal (war.gov/PURSUE, Project Blue Book) — public domain by statute** (17 U.S.C. §105). Full verbatim text, no restriction. This is the bulk of the corpus.
- **Public-domain by age** (e.g. Canada Crown copyright, ~50-yr expiry; older records) — full verbatim text.
- **Openly licensed** (UK MoD via TNA — catalogue descriptions under OGL v3.0) — full text with the OGL notice.
- **Rights-reserved** (GEIPAN/CNES, Italy AM, modern foreign records) — the record's *expressive text* stays under the source's copyright (France/Italy have no §105 equivalent: a government record there can be **both public and copyrighted**). VegaVault reproduces it under a **non-commercial, educational fair-use / fair-dealing** rationale and manages the residual by **notice-and-takedown** (below). The source's copyright is **acknowledged** on the card (e.g. the CNES notice verbatim); the records are **not** relabelled as unprotected.

Supporting points, applied throughout:
- **A website's Terms of Use govern its *service*, not the *records.*** ToU are contract terms about accessing a site; they don't turn a public record into protected content and don't bind third parties who hold the same record from elsewhere. We rely on the records and the facts, not on any site's terms.
- **Facts are free** (Feist). Dates, places, classifications, witness counts — never copyrightable; much of a card is fact.
- **Non-commercial, no market harm.** VegaVault isn't sold or monetized; costs are covered by optional Open Collective sponsorship on a public 501(c)(6)-hosted ledger. Reproducing records that the sources give away neither competes with nor substitutes for any market — the core of the fair-use purpose and market-effect factors, and concrete proof there is no commercial exploitation.
- **Attributed, linked, not passed off.** Every card names the source and deep-links the authoritative page/scan, driving traffic *back* to the origin — the opposite of misappropriation.
- **Already public at scale.** Full mirrors of these datasets exist publicly already; VegaVault adds provenance and geography, not new disclosure.
- **Per-record delivery, no bulk export.** The corpus is not published as a downloadable dataset or bulk endpoint, and source text is **not** committed to the repo; each record's text is served individually from the database when its card is opened. Nothing exposes a *substantial part* of any source database to the public — the specific act the EU sui-generis database right targets.

**Notice-and-takedown (the safety valve, in place of permission emails).**
- We do **not** pre-clear by emailing rights bodies (reversed 2026-07-17; the drafts in `PERMISSION_EMAILS.md` are retained but not sent). Instead we publish a clear **rights/takedown contact — team@vegavault.io** — and commit to **acting promptly on any good-faith request** to remove, restrict, or correct a source's content.
- **The contact lives in ONE place — the app's About modal (and the Terms).** A reachable contact *is* the whole mechanism; do **not** repeat takedown wording per-card or across the UI. Restating it everywhere adds nothing legally and reads as noise/AI-slop — the same discipline D-022 applied by moving source notices off the card face into tooltips/Terms.
- On a valid objection we remove or restrict that source's text (falling back to facts + deep-link), and log it in `DECISIONS.md` + the source register.
- This reactive stance is a deliberate, documented **risk-tolerance** decision for a non-commercial, provenance-first collection (**D-030**) — **not** a claim of license over rights-reserved text.

---

## 1. Software & services

| Component | Role in app | License / terms | Non-commercial use OK? | Attribution required |
|---|---|---|---|---|
| **CesiumJS** | 3D globe engine | Apache-2.0 (open source) | ✅ Yes | Keep license/notice in distribution |
| **Cesium ion** (assets: World Terrain, OSM Buildings, proposed Moon Terrain) | Terrain + buildings streamed from ion | Free **Community** tier = **non-commercial / evaluation** | ✅ **Yes — project is non-commercial** (confirm Cesium's OSS/nonprofit terms; paid plan only if it ever monetizes) | On-screen ion credits must stay visible |
| **Stadia Maps** (Alidade Smooth Dark base map) | Base map tiles | Free tier = **non-commercial / eval / academic** | ✅ **Yes (non-commercial)** — free tier explicitly allows it (code also mentions a paid tier; either is fine) | © Stadia Maps, © OpenMapTiles, © OpenStreetMap + links |
| **OpenStreetMap / OpenMapTiles** (data inside Stadia tiles + ion OSM Buildings) | Map + building data | **ODbL** | ✅ Yes | **Required, visible on map**: "© OpenStreetMap contributors," "© OpenMapTiles," link to osm.org/copyright |
| **Supabase** | Auth + region dashboard | Free tier allows commercial too | ✅ Yes | None (keep RLS on; anon key is meant to be public) |
| **Netlify** | Static hosting | Free **Starter** | ✅ Yes | None |
| **TiddlyWiki** | The wiki | BSD 3-Clause | ✅ Yes | Keep license notice |
| **Split.js**, **satellite.js** (if added), **supabase-js** | Libraries | MIT / Apache-2.0 | ✅ Yes | Keep license notices |
| **Lucide** | UI icons | ISC | ✅ Yes | Keep license notice |
| **Chakra Petch, IBM Plex Mono** (Google Fonts) | Fonts | SIL OFL 1.1 | ✅ Yes | Don't sell the font alone; OFL notice |
| **"Eurostile"** in CSS font stacks | CSS fallback name only | Proprietary (Monotype) — only a risk if a font file is shipped | n/a | Confirm no `.woff/.otf` Eurostile is bundled (grep found none) |
| **DVIDS** (dvidshub.net) | Hosts war.gov videos | US Gov public domain; DVIDS API terms | ✅ Yes | No implied DoD endorsement |

## 2. Record datasets

| Dataset (≈count) | License | Non-commercial OK? | Obligation |
|---|---|---|---|
| **war.gov / PURSUE** — DoW/AARO, FBI, NASA, State (222) | US Gov **public domain**, 17 U.S.C. §105 | ✅ Yes | Credit originating agency; **no implied endorsement** (already in `dataSets/sources/uap-disclosure-archive/ATTRIBUTION.md`) |
| **USAF Project Blue Book** (553) | US Gov **public domain**, 17 U.S.C. §105. Case files digitized by NARA (sanitized series NAID 597821); 313 cards deep-link their own catalog entry, the rest the series page (place+month title matching — see `dataSets/uap/bluebook-nara/crosswalk-ambiguities.md`) | ✅ Yes | Courtesy credit to NARA on the card ("records courtesy of NARA", no implied endorsement); NICAP credited as index/geocoding source |
| **GEIPAN / CNES** (1,120 — classes **C+D only**, of a 3,368-case catalog; A/B dropped 2026-07-15 per the record-scope standing policy) | **© CNES, all rights reserved.** Reproduction/extraction **prohibited except private copying or educational purposes**, with the mandatory notice *"ce document est extrait du site Internet GEIPAN."* | **Non-commercial/educational — the app fits that framing.** Residual constraint is the **EU sui-generis database right** (bulk extraction), not commercial use. | **Full source text** shown in the card's expandable panel as GEIPAN's own content — **deep-link every card, CNES notice verbatim, source copyright acknowledged** (D-030) — reproduced under non-commercial fair-use + **notice-and-takedown** (§0.5); **no re-hosting** of PDFs/images; bulk archive stays out of the public repo. The C+D scope (1,120 of 3,368) is retained as an **editorial** choice (unexplained + insufficient-data, D-018), not a copyright device. See §0.5, §4. |
| **Canada — LAC "Canada's UFOs"** (≈5,400 item pages → CAN-##### sightings) | **Crown copyright (Canada), ~50-yr term** — records dated ≤1975 are **public domain by age**; later records carried as facts + our own gloss under non-commercial fair dealing (research/education). No per-item rights flag exists on the source; the split is date-based and carried per record in `license`. | ✅ Non-commercial fits | Credit "Records courtesy of Library and Archives Canada"; **≤1975 items are public-domain (full text as of right); later items reproduced under the same non-commercial fair-use + notice-and-takedown posture** (§0.5); defensive mirror retained locally (source is decommissioning) |
| **Italy — Aeronautica Militare OVNI archive** (456) | Italian MOD public reporting archive (no explicit licence on the page) | ✅ Non-commercial fits | **Full source text** (with an English gloss where useful) shown as the AM's content; every card deep-links the AM's own PDF; source copyright acknowledged; reproduced under non-commercial fair-use + notice-and-takedown (§0.5); no re-hosting of the PDFs (mirrored locally, gitignored) |
| **UK — MoD UFO files via TNA Discovery** (456) | **Catalogue metadata: OGL v3.0** (descriptions quotable). **Page images excluded from free reuse** — never fetched or re-hosted. Records themselves Crown copyright. | ✅ Yes (OGL permits commercial too) | Mandatory attribution on every card: *"Contains public sector information licensed under the Open Government Licence v3.0."* Only OPEN records shipped (closed/retained excluded so every link resolves) |
| **Chile — SEFAA / DGAC** (252 — **"Relato" only**; identified/false/foreign classes dropped per record-scope, D-034) | Chilean civil-aviation (DGAC) public UAP archive; **no explicit licence, no §105 equivalent** (foreign gov) | ✅ Non-commercial fits | **Bucket C** (§2.1): the SEFAA case text (Spanish) shown as the source's attributed content under non-commercial fair-use + **notice-and-takedown** (§0.5); source copyright acknowledged; deep-link every case; PDFs not re-hosted; **English default via D-032**; **shipped 2026-07-17 (D-034)**, CL-#### |
| **Nominatim / OpenStreetMap geocoding** (build-time, Canada + Italy + Chile places) | ODbL (OSM data); Nominatim usage policy (1 req/s, cached, identified UA) | ✅ Yes | Visible credit: "Geocoding © OpenStreetMap contributors" (card provenance + credits panel); committed cache prevents re-querying |
| **Card bodies — one policy** (CARD_BODY_FULLTEXT_SPEC) | **Every record's expandable body carries the ACTUAL text of the source record**, presented as *the source's content* (not VegaVault's). PD/§105 (war.gov, Blue Book) and openly-licensed (TNA OGL v3.0) sources carry it as of right; rights-reserved sources (GEIPAN, Italy, modern Canada) under §0.5's non-commercial fair-use + notice-and-takedown posture. The retired Track-2 AI-generated stand-ins and 5-gram originality guard are gone — no synthetic text stands in for a real record. | ✅ Yes | Each body names the source + deep-links it; required notices carried (CNES verbatim on GEIPAN, OGL sentence on UK); a rights-holder objection removes/restricts that source's text (falls back to facts + link) — team@vegavault.io |
| ~~**Larry Hatch *U***~~ | — | — | **Dropped from the project** (terse catalog, no narratives, third-party refs). Remove any residual MIT-notice obligation with it. |
| **Institutions** (145) | Blurbs currently from **Wikipedia → CC BY-SA 4.0**; being **re-sourced to AARO HRR Vol I (public domain)** | ✅ Yes | Until re-sourced: **attribute Wikipedia + ShareAlike, or rewrite.** After HRR re-source: public-domain, no share-alike (a net compliance win). |
| Base map geometry | OSM **ODbL** (see §1) | ✅ Yes | Visible attribution |

---

### 2.1 Rights buckets — every source evaluated (D-030)

The full-text posture applies to **all record sources**, sorted into three buckets by *how* the text is cleared. The card body is the source's **actual text** in every case; the bucket only changes the legal basis and the notice carried. (For non-English sources — GEIPAN FR, Italy IT, Chile ES — the card *defaults* to a VegaVault **English translation**, a clearly-marked derivative (`body_long_en`, D-032), with the source's original attributed text one toggle away.)

| Bucket | Basis | Full-text treatment | Sources |
|---|---|---|---|
| **A · Public domain** | US-federal (17 U.S.C. §105) or copyright expired by age | Verbatim, as of right, no permission | war.gov/PURSUE, Project Blue Book, Canada LAC **≤1975**; (future US-gov: NASA ASRS, FAA) |
| **B · Openly licensed** | A real open licence whose terms we meet | Verbatim under the licence + its notice/attribution | UK/TNA catalogue descriptions (**OGL v3.0**), Wikidata (**CC0**); (future Zenodo items = per-item CC) |
| **C · Rights-reserved public records** | No open licence, no §105 equivalent abroad → **non-commercial fair-use + notice-and-takedown**, copyright acknowledged | Verbatim as the source's *attributed* content; source copyright notice carried; removable on request (team@vegavault.io) | GEIPAN/CNES, Italy AM, Canada LAC **>1975**, **Chile SEFAA (shipped, D-034)**; (future foreign-gov: Brazil Fundo OVNI) |

**Non-record / support sources** (unchanged): OSM / Stadia / OpenMapTiles tiles + Nominatim geocoding = **ODbL** (visible attribution); base libraries + fonts = their OSS licences (§1).

**The one true exception — institutions (business-listing blurbs), NOT public records.** Institution cards (145) are *descriptions*, not reproduced government records, so bucket C's fair-use/takedown logic does **not** apply. Their blurbs currently derive from **Wikipedia (CC BY-SA 4.0)** — a **copyleft licence** a takedown posture cannot cure. Comply by either **(a)** finishing the re-source to **AARO HRR Vol I (public domain)** — bucket A, the clean fix — or **(b)** carrying the **CC BY-SA attribution + ShareAlike** notice. Pick one before public launch; never treat CC BY-SA text as "reproduce-and-takedown."

**Rule for any new source:** classify into A/B/C on intake — US-gov → A; explicit open licence → B; foreign-gov or rights-unstated public record → C. A **copyleft / share-alike** licence (CC BY-SA, GPL-style data) is handled by *licence compliance*, never by takedown.

---

## 3. Funding — Open Collective / OSC (non-commercial)

- Money flows to **Open Collective (Open Source Collective fiscal host, 501(c)(6))**, which holds it and **reimburses project costs** — it never becomes for-profit revenue. Mechanics in §8.
- **Not tax-deductible** for givers (OSC is 501(c)(6), not a charity). **Never say "tax-deductible" or imply 501(c)(3).** Frame the ask as *"Support this open-source project / help cover server costs"* via Open Collective.
- No for-profit charitable-solicitation problem — the funds go to the nonprofit host, not solicited into Teluric LLC.
- At POC stage donations are optional and low-key; stand up the Collective at/around public launch.

---

## 4. Commercial-use conflicts — resolved by going non-commercial

The earlier "monetizing = commercial use" problem is **gone**: the project is non-commercial and OSC-funded.

- **Cesium ion / Stadia — ✅ now within the free (non-commercial) tiers.** Confirm eligibility with each (Cesium has OSS/nonprofit consideration; Stadia's free tier explicitly allows non-commercial + academic). Keep credits visible. Only revisit if the project ever monetizes.
- **GEIPAN — copyright on the narrative text + the EU database right, handled reactively.** French law has no §105 equivalent, so a GEIPAN case narrative is copyrighted even though it's a public record; the **sui-generis database right** separately restricts extracting a *substantial part* of the DB regardless of commerce. VegaVault reproduces the case text anyway, as GEIPAN's attributed content, under a **non-commercial + educational fair-use / fair-dealing** rationale, and manages the residual by **notice-and-takedown** (team@vegavault.io) rather than pre-clearance. The C+D scope (1,120 of 3,368) is retained for **editorial** reasons (D-018) and incidentally keeps extraction well under the whole catalog. Every card deep-links the CNES case page, carries the CNES notice verbatim, and acknowledges CNES copyright; PDFs/images are **not re-hosted**; the bulk archive stays out of the public repo, and the case text lives in the database and is served **per-record on demand** (no public bulk export of the catalog — the act the database right targets). This is a deliberate, documented **risk-tolerance** decision (D-030) — **not** a claim of license. (Same posture applies to the other rights-reserved scrapes — Italy AM, Chile SEFAA, modern Canada LAC — see `CONDITIONAL_SOURCES_HANDOFF.md`.)
- **Open-sourcing raises one new must-do:** keep **restricted data out of the public repo** — a public OSS repo bundling GEIPAN (or the scraped national-archive sources) *worsens* the redistribution exposure. And **rotate/restrict the Cesium ion token + Supabase keys before the repo goes public.**
- **Supabase, Netlify, public-domain data, OSS libraries — ✅ fine** with attribution.

---

## 5. Attribution obligations (what must be visible in-app)

- **Map:** you already render `"Map tiles by Stadia Maps. Data by OpenStreetMap, under ODbL."` ✅ — **add "© OpenMapTiles"** and make "OpenStreetMap" link to osm.org/copyright to fully satisfy ODbL + Stadia's guide.
- **Cesium ion assets:** keep the on-screen Cesium credits visible — don't hide the credit container.
- **war.gov / DVIDS / FBI / NASA:** public-domain, no endorsement — covered by `ATTRIBUTION.md`; **surface a short version in the app's About/credits.**
- **Institutions:** if any blurb still derives from Wikipedia, add "Descriptions adapted from Wikipedia, CC BY-SA 4.0" + link — **or** finish the re-source to AARO HRR Vol I (public domain) to drop the ShareAlike obligation entirely.
- **GEIPAN:** CNES notice verbatim on every case card; the card now shows GEIPAN's actual case text as the source's attributed content (§0.5); notice ≠ permission, handled by takedown — see §4. *Placement since
  2026-07-16 (Troy):* the notice (EN + FR verbatim) rides the card's **source-pill tooltip** rather than
  a visible paragraph — still delivered with every card; the site Terms page carries the standing
  educational-use statement. Same move for all per-source provenance/attribution prose (incl. the TNA
  OGL v3.0 sentence): record cards surface it via the source pill's tooltip (D-022).
- **OSC:** the app's funding link should read as "support," never "tax-deductible."

---

## 6. Risk register (non-commercial / open-source model)

| Risk | Severity | Note |
|---|---|---|
| Restricted data (GEIPAN + scraped sources) bundled into the **public** OSS repo | **Med–High** | Keep the data out of the open-source repository; load separately |
| Calling OSC donations "tax-deductible" / implying 501(c)(3) | **Medium** | OSC is 501(c)(6); frame as "support," never deductible |
| Reproducing rights-reserved source text (GEIPAN narrative, Italy AM, modern Canada) + GEIPAN **EU database right** | **Medium** | Accepted, documented risk (D-030): non-commercial + attribution + deep-link + copyright acknowledged + **notice-and-takedown** (team@vegavault.io); remove/restrict any source on valid request. Already-public mirrors, **per-record on-demand delivery (no bulk export)**, and no market harm lower real exposure |
| Secrets (Cesium ion token, Supabase keys) exposed when the repo goes public | **Medium** | Domain-restrict the ion token, confirm Supabase RLS, before publishing |
| Wikipedia CC BY-SA blurbs uncredited / not ShareAlike | **Medium** | Finish HRR re-source (PD), or attribute + rewrite |
| Cesium ion / Stadia non-commercial eligibility unconfirmed | **Low** | Confirm OSS/nonprofit terms with each; keep credits visible |
| OpenMapTiles credit missing from the map line | **Low** | Add "© OpenMapTiles" + osm.org/copyright link |
| "Eurostile" proprietary font actually bundled | **Low** | Grep found none; keep it fallback-only |
| Supabase RLS disabled on public tables | **Low** | Ensure row-level security |

---

## 7. Remediation checklist

1. **Frame the ask:** "Support this open-source project via Open Collective / help cover server costs" — never "tax-deductible," "nonprofit," or "charity."
2. **Open-source the code** under an OSI license; **keep restricted data (GEIPAN + scraped national-archive sources) out of the public repo.**
3. **Rotate/domain-restrict the Cesium ion token + Supabase keys before the repo goes public;** verify Supabase RLS.
4. **Confirm non-commercial eligibility** with Cesium ion (OSS/nonprofit) and Stadia; keep on-screen credits.
5. **Add an in-app Credits/Licenses page:** OSM+OpenMapTiles+Stadia, Cesium ion, war.gov/§105 + no-endorsement, Wikipedia CC BY-SA (or HRR-resourced), TiddlyWiki/Split.js/Lucide/fonts.
6. **Content discipline:** show each record's **actual source text** as the source's attributed content, deep-link it, carry required notices (CNES, OGL); **no re-hosting** of PDFs/images; keep bulk archives + secrets out of the public repo.
7. **Notice-and-takedown, not pre-clearance:** publish a **"Rights & takedown" contact (team@vegavault.io)** in the app Terms and act promptly on requests; stand up the Open Collective; optionally get an **IP-attorney review** of the fair-use + takedown posture for the rights-reserved sources. (No permission emails — superseded 2026-07-17, D-030.)

---

## 8. Funding & fiscal hosting (confirmed model)

**Model:** fund VegaVault through **Open Source Collective (OSC)** as fiscal host — not by routing money into Teluric LLC.

**Why it fits:**
- Funds are held by a nonprofit host and spent transparently on project costs (hosting/API bills **reimbursed as expenses**), so they never become for-profit revenue — and it **makes the whole project genuinely non-commercial**, which is what clears the Cesium ion / Stadia free tiers.
- No 501(c)(3) needed. OSC is a **501(c)(6)**; contributions are **not tax-deductible** for individual givers — which you don't need.
- Fee ~**10%**; public income/expense ledger.

**Prerequisites:**
1. **Open-source the code** under an OSI-approved license (MIT / Apache-2.0). Required by OSC.
2. **Keep restricted data out of the public repo** — do not bundle GEIPAN or the scraped national-archive sources.
3. **Rotate/restrict secrets before the repo goes public** — domain-restrict the Cesium ion token; confirm Supabase RLS.
4. Prefer an **org-owned repo with 2+ admins** (OSC leans away from solo personal repos; the project is on a solo GitLab repo).

**Steps:** create a Collective on opencollective.com → apply to OSC as fiscal host → connect payout (Stripe/PayPal), optionally route **GitHub Sponsors** into it → add a **"Support"** link pointing to the Open Collective page → submit hosting/API invoices as **expenses**. (Teluric may **invoice/reimburse** the Collective for real costs/work — reimbursements aren't income; invoices are, with a 1099 over $600.)

**What OSC does NOT change:**
- **GEIPAN & other rights-reserved sources** — the copyright/database-right question is independent of funding; handled by non-commercial fair-use + **notice-and-takedown** (team@vegavault.io), copyright acknowledged (D-030); the **bulk archive stays out of the public repo.**
- It **does** resolve the commercial-use concern for **Cesium ion / Stadia** by making the project genuinely non-commercial (confirm eligibility with each).

## 9. Sources

- Cesium ion Terms / Pricing / Attribution — https://cesium.com/legal/terms-of-service/ · https://cesium.com/platform/cesium-ion/pricing/ · https://cesium.com/learn/ion/content-usage-and-attribution-guide/
- Stadia Maps Pricing / Terms / Attribution — https://stadiamaps.com/pricing/ · https://stadiamaps.com/terms-of-service/ · https://docs.stadiamaps.com/attribution/
- OpenStreetMap ODbL attribution — https://osmfoundation.org/wiki/Licence/Attribution_Guidelines · https://www.openstreetmap.org/copyright
- Supabase terms / billing — https://supabase.com/terms · https://supabase.com/docs/guides/platform/billing-faq
- Netlify Acceptable Use / Terms — https://www.netlify.com/legal/acceptable-use-policy/
- GEIPAN/CNES legal notice — https://www.cnes-geipan.fr/en/mentions_legales
- EU sui-generis database right (Directive 96/9/EC) — https://eur-lex.europa.eu/eli/dir/1996/9/oj
- Open Source Collective (fiscal host, 501(c)(6)) — https://docs.oscollective.org/ · https://docs.oscollective.org/how-it-works/tax-info

*Compiled July 2026; model updated to non-commercial / open-source / OSC-funded. Verify live terms before relying on any line here.*
