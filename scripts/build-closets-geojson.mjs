// build-closets-geojson.mjs — Geocode every addressed closet in
// git/closets-data.json (Census Geocoder) and emit a national marker
// FeatureCollection whose gislinks match the generated wiki cards' -MA-N
// gislinks (so markers click through to their cards).
//
// Run AFTER generate-closet-tiddlers.mjs (markers need card gislinks).
//
// Usage:
//   node scripts/build-closets-geojson.mjs --dry-run   (geocode first 5 only)
//   node scripts/build-closets-geojson.mjs

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import https from "node:https";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, "..");
const US_ROOT = path.join(ROOT, "dataSets", "ATLASdata", "US");
const CLOSETS_DATA = path.join(ROOT, "git", "closets-data.json");
const MA_DIR = path.join(ROOT, "wiki-folder", "tiddlers", "material-assistance");
const CACHE_DIR = path.join(ROOT, "scripts", "cache");
const CACHE_FILE = path.join(CACHE_DIR, "closet-geocodes.json");
const OUT_GEOJSON = path.join(US_ROOT, "national-closets.geojson");
const OUT_DIR = path.join(ROOT, "scripts", "output");
const REPORT = path.join(OUT_DIR, "closet-geojson-report.md");
const RATE_MS = 250;

const args = process.argv.slice(2);
const DRY_RUN = args.includes("--dry-run");

const sleep = ms => new Promise(r => setTimeout(r, ms));

function normName(s) {
    return (s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

// --- read field block of a .tid ----------------------------------------
function readFields(file) {
    const text = fs.readFileSync(file, "utf8");
    const fields = {};
    for (const line of text.split(/\r?\n/)) {
        if (line.trim() === "") break;
        const m = /^([A-Za-z0-9_.-]+):\s?(.*)$/.exec(line);
        if (m) fields[m[1]] = m[2];
        else break;
    }
    return fields;
}
function listTidsRecursive(dir) {
    const out = [];
    if (!fs.existsSync(dir)) return out;
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, ent.name);
        if (ent.isDirectory()) out.push(...listTidsRecursive(p));
        else if (ent.isFile() && ent.name.endsWith(".tid")) out.push(p);
    }
    return out;
}

// --- Census geocoder ----------------------------------------------------
function censusGeocode(address) {
    return new Promise(resolve => {
        const url = "https://geocoding.geo.census.gov/geocoder/locations/onelineaddress"
            + "?address=" + encodeURIComponent(address)
            + "&benchmark=Public_AR_Current&format=json";
        https.get(url, { timeout: 15000, headers: { "User-Agent": "fcATLAS-closet-geocoder" } }, res => {
            let data = "";
            res.on("data", c => data += c);
            res.on("end", () => {
                try {
                    const j = JSON.parse(data);
                    const matches = j.result && j.result.addressMatches;
                    if (matches && matches.length) {
                        const c = matches[0].coordinates;
                        resolve({ lon: c.x, lat: c.y });
                    } else resolve(null);
                } catch { resolve(null); }
            });
        }).on("error", () => resolve(null)).on("timeout", function () { this.destroy(); resolve(null); });
    });
}

// Strip ZIP from a composite "..., ST 12345" address.
function stripZip(addr) {
    return addr.replace(/,?\s*\d{5}(-\d{4})?\s*$/, "").trim();
}
// Strip suite / # unit fragments.
function stripSuite(addr) {
    return addr
        .replace(/,?\s*(#|suite|ste\.?|unit|apt\.?)\s*\S+/ig, "")
        .replace(/\s{2,}/g, " ")
        .trim();
}

async function main() {
    const closets = JSON.parse(fs.readFileSync(CLOSETS_DATA, "utf8"));

    // gislink lookup: normalizedName -> gislink, harvested from the
    // generated material-assistance cards so markers === cards.
    const nameToGislink = {};
    for (const file of listTidsRecursive(MA_DIR)) {
        const f = readFields(file);
        const nm = f["program-name"] || f.title || "";
        const gl = (f.gislink || "").trim();
        if (nm && /^\d{5}-MA-\d+$/.test(gl)) nameToGislink[normName(nm)] = gl;
    }

    // persistent geocode cache
    fs.mkdirSync(CACHE_DIR, { recursive: true });
    let cache = {};
    if (fs.existsSync(CACHE_FILE)) {
        try { cache = JSON.parse(fs.readFileSync(CACHE_FILE, "utf8")); } catch { cache = {}; }
    }

    // Only closets WITH a street address are geocode candidates.
    const candidates = closets.filter(c => {
        const street = (c.street_address || "").trim()
            || (c.address && /\d/.test(c.address) ? c.address : "");
        return !!street;
    });

    const limit = DRY_RUN ? Math.min(5, candidates.length) : candidates.length;

    let geocoded = 0, cached = 0, failed = 0;
    const features = [];
    const failedList = [];     // wiki-only
    const noGislink = [];      // excluded — no card target

    for (let i = 0; i < limit; i++) {
        const c = candidates[i];
        const full = buildFullAddress(c);
        if (!full) { failed++; failedList.push({ name: c.name, reason: "no-address" }); continue; }

        let coords = null;
        let source = "geocode";
        if (cache[full] !== undefined) {
            coords = cache[full];   // may be null (cached miss)
            cached++;
            source = "cache";
        } else {
            // Try full, then without zip, then without suite.
            coords = await censusGeocode(full);
            await sleep(RATE_MS);
            if (!coords) {
                const noZip = stripZip(full);
                if (noZip !== full) {
                    coords = await censusGeocode(noZip);
                    await sleep(RATE_MS);
                }
            }
            if (!coords) {
                const noSuite = stripSuite(stripZip(full));
                if (noSuite !== full) {
                    coords = await censusGeocode(noSuite);
                    await sleep(RATE_MS);
                }
            }
            cache[full] = coords; // store result (incl. null miss)
            if (!DRY_RUN) fs.writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 2), "utf8");
            if (coords) geocoded++;
        }

        if (!coords) {
            failed++;
            failedList.push({ name: c.name, reason: "no-match", address: full });
            continue;
        }

        // gislink must come from the card; otherwise the marker has no target.
        const gislink = nameToGislink[normName(c.name)];
        if (!gislink) {
            noGislink.push(c.name);
            continue;
        }
        const fips = gislink.slice(0, 5);

        features.push({
            type: "Feature",
            properties: {
                name: c.name,
                type: c.type || "Foster Closet",
                address: full,
                city: c.city || "",
                state: c.state || "",
                phone: c.phone || "",
                website: c.website || "",
                countiesServed: c.counties_named || "",
                itemsProvided: c.items_provided || "",
                gislink,
                fips,
            },
            geometry: { type: "Point", coordinates: [coords.lon, coords.lat] },
        });
    }

    const fc = {
        type: "FeatureCollection",
        name: "National Closets (Material Assistance)",
        features,
    };

    if (!DRY_RUN) {
        fs.writeFileSync(OUT_GEOJSON, JSON.stringify(fc, null, 2), "utf8");
        console.log(`Wrote ${path.relative(ROOT, OUT_GEOJSON)} (${features.length} features)`);
    }

    // --- report ---------------------------------------------------------
    let md = `# Closet GeoJSON Report\n\n`;
    md += `Generated: 2026-06-11${DRY_RUN ? " (DRY RUN — first 5 candidates only, no files written)" : ""}\n\n`;
    md += `## Totals\n\n`;
    md += `- Address candidates processed: **${limit}** of ${candidates.length}\n`;
    md += `- Geocoded (fresh): **${geocoded}**\n`;
    md += `- From cache: **${cached}**\n`;
    md += `- Failed (wiki-only, no marker): **${failed}**\n`;
    md += `- Geocoded but no card gislink (excluded): **${noGislink.length}**\n`;
    md += `- Features emitted: **${features.length}**\n\n`;
    if (failedList.length) {
        md += `## Failed geocodes (wiki-only)\n\n`;
        for (const f of failedList) md += `- ${f.name} — ${f.reason}${f.address ? ` (${f.address})` : ""}\n`;
        md += `\n`;
    }
    if (noGislink.length) {
        md += `## Geocoded but no card gislink (excluded — generate cards first)\n\n`;
        for (const n of noGislink) md += `- ${n}\n`;
        md += `\n`;
    }

    if (!DRY_RUN) {
        fs.writeFileSync(REPORT, md, "utf8");
        console.log(`Report: ${path.relative(ROOT, REPORT)}`);
    } else {
        console.log(`[dry-run] geojson + report NOT written. Preview:\n`);
        console.log(md);
        if (features.length) {
            console.log(`--- sample feature ---`);
            console.log(JSON.stringify(features[0], null, 2));
        }
    }

    console.log("=== SUMMARY ===");
    console.log(`Processed: ${limit}  Geocoded: ${geocoded}  Cached: ${cached}  Failed: ${failed}  NoGislink: ${noGislink.length}  Features: ${features.length}`);
}

// Composite address for geocoding ("street, City, ST ZIP").
function buildFullAddress(c) {
    if (c.address && /[,]/.test(c.address) && /\d/.test(c.address)) return c.address;
    const parts = [];
    const street = c.street_address || c.address || "";
    if (street) parts.push(street);
    let tail = "";
    if (c.city) tail += c.city;
    if (c.state) tail += (tail ? ", " : "") + c.state;
    if (c.zip) tail += (tail ? " " : "") + c.zip;
    if (tail) parts.push(tail);
    return parts.join(", ");
}

main().catch(e => { console.error(e); process.exit(1); });
