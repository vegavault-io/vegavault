// bake-closets-data.js — Build git/closets-data.json from per-state
// material-assistance CSVs.
//
// Why CSV not GeoJSON: the GeoJSON only stores the closet's PHYSICAL
// location FIPS. The CSV has a "Counties Served" column with multiple
// FIPS per closet (regional service areas). For the Free Stuff panel
// we filter by "does this closet serve county X" — not "is this closet
// physically located in county X" — so we need the multi-county data.
//
// Usage:
//   node scripts/bake-closets-data.js

const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..", "dataSets", "ATLASdata", "US");
const OUT  = path.join(__dirname, "..", "git", "closets-data.json");

// Parse a single CSV line, respecting quoted fields with embedded commas.
function parseCsvLine(line) {
    const out = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
        const c = line[i];
        if (c === '"') {
            // Doubled quote inside a quoted field => literal quote
            if (inQuotes && line[i + 1] === '"') { cur += '"'; i++; }
            else inQuotes = !inQuotes;
        } else if (c === "," && !inQuotes) {
            out.push(cur); cur = "";
        } else {
            cur += c;
        }
    }
    out.push(cur);
    return out;
}

function parseCsv(text) {
    // Handle CRLF and ensure quoted multi-line fields don't break — most of
    // these CSVs are single-line-per-record but a few have embedded newlines
    // inside quoted Notes. Do a 2-pass: first join continuation lines that
    // started inside a quote.
    const rawLines = text.split(/\r?\n/);
    const joined = [];
    let buffer = "";
    let inQuotes = false;
    for (const line of rawLines) {
        const qCount = (line.match(/"/g) || []).length;
        buffer += (buffer ? "\n" : "") + line;
        // Toggle inQuotes for every quote in the line
        if (qCount % 2 !== 0) inQuotes = !inQuotes;
        if (!inQuotes) {
            joined.push(buffer);
            buffer = "";
        }
    }
    if (buffer) joined.push(buffer);
    if (!joined.length) return [];

    const header = parseCsvLine(joined[0]).map(h => h.trim());
    const records = [];
    for (let i = 1; i < joined.length; i++) {
        if (!joined[i].trim()) continue;
        const cells = parseCsvLine(joined[i]);
        const row = {};
        for (let j = 0; j < header.length; j++) row[header[j]] = (cells[j] || "").trim();
        records.push(row);
    }
    return records;
}

// Normalize a county FIPS list field — handles "47037, 47187, 47149" → ["47037","47187","47149"]
function parseFipsList(s) {
    if (!s) return [];
    return s.split(/[\s,;]+/)
        .map(x => x.replace(/[^0-9]/g, ""))
        .filter(x => x.length === 5);
}

function normalizeUrl(u) {
    if (!u) return "";
    const trimmed = u.trim();
    if (!trimmed) return "";
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    return "https://" + trimmed;
}

const states = fs.readdirSync(ROOT);
const all = [];
let stateCount = 0;
const byState = {};

for (const st of states) {
    const dir = path.join(ROOT, st, "domainData", "materialAssistance");
    if (!fs.existsSync(dir)) continue;
    const csvName = fs.readdirSync(dir).find(f => f.endsWith("_foster_closets_organizations.csv"));
    if (!csvName) continue;
    const csv = fs.readFileSync(path.join(dir, csvName), "utf8");
    const rows = parseCsv(csv);
    stateCount++;
    for (const r of rows) {
        if (!r["Organization Name"]) continue;
        const fipsList = parseFipsList(r["County FIPS Codes"] || "");
        const primaryFips = fipsList[0] || "";
        const addressParts = [r["Street Address"], r["City"], r["State"], r["ZIP"]].filter(Boolean);
        all.push({
            name:            r["Organization Name"],
            type:            r["Type"] || "Foster Closet",
            address:         addressParts.join(", "),
            city:            r["City"] || "",
            state:           r["State"] || st,
            zip:             r["ZIP"] || "",
            phone:           r["Phone"] || "",
            email:           r["Email"] || "",
            website:         normalizeUrl(r["Website"] || ""),
            // Multi-county service area — the FIPS this closet *serves*, not
            // just where it's physically located. Used to filter listings.
            counties_served: fipsList,
            counties_named:  r["Counties Served"] || "",
            fips:            primaryFips,   // first served FIPS (usually physical location)
            region:          r["DCS Region"] || r["Region"] || "",
            items_provided:  r["Items Provided"] || "",
            hours:           r["Hours"] || "",
            notes:           r["Notes"] || "",
        });
        byState[st] = (byState[st] || 0) + 1;
    }
}

fs.writeFileSync(OUT, JSON.stringify(all));
console.log(`Wrote ${OUT}`);
console.log(`Total closets: ${all.length} across ${stateCount} jurisdictions`);
console.log(`Size: ${(JSON.stringify(all).length / 1024).toFixed(1)} KB`);
console.log(`By state:`, JSON.stringify(byState));

// Smoke test: how many serve Davidson County, TN (47037)?
const davidson = all.filter(c => c.counties_served.includes("47037"));
console.log(`\nDavidson County (47037) service area: ${davidson.length} closets`);
for (const c of davidson) console.log(`  - ${c.name} (${c.city})`);
