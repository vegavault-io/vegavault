// fetch-tna-discovery.mjs — harvest UK MoD UFO file metadata from The National
// Archives' Discovery API.
//
// The API is public, no auth (verified 2026-07-15): catalogue METADATA is
// reusable under the Open Government Licence v3.0 (page images are NOT — we
// never fetch or re-host those; cards link out to the Discovery record).
//
// Queries several MoD-adjacent series for UFO-related files under three terms
// ("UFO", "unidentified flying object", and the pre-1959 era's "flying
// saucer"), pages via sps.page, and writes:
//   dataSets/sources/uk-tna/raw/<series>-<term>-p<N>.json   (gitignored)
//   dataSets/sources/uk-tna/records.json                    (committed compact)
// Compact keeps: piece/item-level records (catalogueLevel >= 6) held at TNA,
// deduped by id. closureStatus is kept so the builder can restrict to open
// records ('O') and report what it excluded.
//
// Usage: node scripts/uk/fetch-tna-discovery.mjs
import { writeFileSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SRC = join(ROOT, 'dataSets', 'sources', 'uk-tna');
const RAW = join(SRC, 'raw');
mkdirSync(RAW, { recursive: true });

const API = 'https://discovery.nationalarchives.gov.uk/API/search/records';
const UA = 'VegaVault-Archive/1.0 (non-commercial; rtnall@gmail.com)';
const SERIES = ['DEFE 24', 'DEFE 31', 'AIR 2', 'AIR 20', 'PREM'];
const TERMS = ['UFO', '"unidentified flying object"', '"flying saucer"'];
const PAGE_SIZE = 100;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const byId = new Map();
let kept = 0, droppedLevel = 0, droppedHeld = 0;

for (const series of SERIES) {
  for (const term of TERMS) {
    let page = 1, total = null;
    for (;;) {
      await sleep(500);
      const url = `${API}?sps.searchQuery=${encodeURIComponent(term)}&sps.recordSeries=${encodeURIComponent(series)}&sps.resultsPageSize=${PAGE_SIZE}&sps.page=${page}`;
      const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
      if (!res.ok) { console.error(`[uk-tna] HTTP ${res.status} ${series} ${term} p${page}`); break; }
      const j = await res.json();
      if (total == null) { total = j.count; console.log(`[uk-tna] ${series} · ${term}: ${total} hits`); }
      const recs = j.records || [];
      writeFileSync(join(RAW, `${series.replace(/\s+/g, '')}-${term.replace(/[^A-Za-z]+/g, '')}-p${page}.json`), JSON.stringify(j));
      for (const r of recs) {
        if (byId.has(r.id)) continue;
        const heldTna = (r.heldBy || []).some((h) => /National Archives, Kew/i.test(h));
        if (!heldTna) { droppedHeld++; continue; }
        if (!(r.catalogueLevel >= 6)) { droppedLevel++; continue; }
        byId.set(r.id, {
          id: r.id,
          reference: r.reference,
          title: r.title || null,
          description: (r.description || '').replace(/<[^>]+>/g, '').trim() || null,
          coveringDates: r.coveringDates || null,
          startDate: r.startDate || null,
          endDate: r.endDate || null,
          catalogueLevel: r.catalogueLevel,
          closureStatus: r.closureStatus || null,
        });
        kept++;
      }
      if (recs.length < PAGE_SIZE) break;
      page++;
    }
  }
}

const records = [...byId.values()].sort((a, b) => a.reference.localeCompare(b.reference, 'en', { numeric: true }));
const meta = {
  fetched: new Date().toISOString().slice(0, 10),
  api: API, series: SERIES, terms: TERMS,
  kept: records.length, droppedNotTna: droppedHeld, droppedAboveItemLevel: droppedLevel,
  license: 'Catalogue metadata: Open Government Licence v3.0 (The National Archives)',
};
writeFileSync(join(SRC, 'records.json'), JSON.stringify({ _meta: meta, records }, null, 1));
console.log('[uk-tna]', JSON.stringify(meta));
