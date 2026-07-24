// generate-closet-tiddlers.mjs — Create missing wiki cards for closets in
// git/closets-data.json. Run AFTER append-closet-discoveries.mjs + rebake
// (node scripts/bake-closets-data.js).
//
// Mirrors the card format of
//   wiki-folder/tiddlers/material-assistance/AL/Bundles of Hope Diaper Bank.tid
//
// Usage:
//   node scripts/generate-closet-tiddlers.mjs --dry-run
//   node scripts/generate-closet-tiddlers.mjs

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, "..");
const US_ROOT = path.join(ROOT, "dataSets", "ATLASdata", "US");
const CLOSETS_DATA = path.join(ROOT, "git", "closets-data.json");
const FIPS_LOOKUP = path.join(US_ROOT, "county-fips-lookup.json");
const TIDDLERS_DIR = path.join(ROOT, "wiki-folder", "tiddlers");
const MA_DIR = path.join(TIDDLERS_DIR, "material-assistance");
const OUT_DIR = path.join(ROOT, "scripts", "output");
const REPORT = path.join(OUT_DIR, "closet-tiddlers-report.md");
const STAMP = "20260611T000000Z";

const args = process.argv.slice(2);
const DRY_RUN = args.includes("--dry-run");

function normName(s) {
    return (s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

// Strip characters illegal in Windows filenames.
function safeFilename(title) {
    return title.replace(/[\\/:*?"<>|]/g, "").trim();
}

// --- read the field block of a .tid (everything before the first blank line)
function readFields(file) {
    const text = fs.readFileSync(file, "utf8");
    const fields = {};
    const lines = text.split(/\r?\n/);
    for (const line of lines) {
        if (line.trim() === "") break;  // end of field block
        const m = /^([A-Za-z0-9_.-]+):\s?(.*)$/.exec(line);
        if (m) fields[m[1]] = m[2];
        else break;
    }
    return fields;
}

// Recursively list .tid files under a dir.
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

const fipsLookup = JSON.parse(fs.readFileSync(FIPS_LOOKUP, "utf8"));
function allStateFips(abbr) {
    const table = fipsLookup.byStateAbbr[abbr];
    if (!table) return [];
    return [...new Set(Object.values(table))];
}

function main() {
    const closets = JSON.parse(fs.readFileSync(CLOSETS_DATA, "utf8"));

    // 1. fips -> countyTitle, from ROOT-level tiddlers only (not subdirs),
    //    matching files whose field block has a 5-digit gislink.
    const fipsToCountyTitle = {};
    for (const ent of fs.readdirSync(TIDDLERS_DIR, { withFileTypes: true })) {
        if (!ent.isFile() || !ent.name.endsWith(".tid")) continue;
        const fields = readFields(path.join(TIDDLERS_DIR, ent.name));
        const gl = (fields.gislink || "").trim();
        if (/^\d{5}$/.test(gl) && fields.title) {
            fipsToCountyTitle[gl] = fields.title;
        }
    }

    // 2. Scan existing material-assistance cards:
    //    (a) normalized program-name dedup set
    //    (b) max -MA-{n} per fips
    //    Also build a GLOBAL title set across ALL wiki-folder/tiddlers for
    //    collision-based disambiguation.
    const existingNorm = new Set();
    const maxMaByFips = {};   // fips -> int
    for (const file of listTidsRecursive(MA_DIR)) {
        const f = readFields(file);
        const nm = f["program-name"] || f.title || "";
        if (nm) existingNorm.add(normName(nm));
        const gl = (f.gislink || "").trim();
        const m = /^(\d{5})-MA-(\d+)$/.exec(gl);
        if (m) {
            const fips = m[1], n = parseInt(m[2], 10);
            if (!maxMaByFips[fips] || n > maxMaByFips[fips]) maxMaByFips[fips] = n;
        }
    }

    // Global title set (exact titles) across the whole tiddler tree.
    const allTitles = new Set();
    for (const file of listTidsRecursive(TIDDLERS_DIR)) {
        const f = readFields(file);
        if (f.title) allTitles.add(f.title);
    }

    // 3. Generate cards for closets with no existing card.
    const created = [];
    const skippedExisting = [];
    const noFipsButCreated = [];
    const plannedTitles = new Set(); // titles we plan to create this run

    for (const c of closets) {
        const nk = normName(c.name);
        if (existingNorm.has(nk)) { skippedExisting.push(c.name); continue; }

        const abbr = (c.state || "").toUpperCase();
        const fips = /^\d{5}$/.test(c.fips || "") ? c.fips : "";

        // Title + disambiguation against ANY existing tiddler title (and
        // against titles already planned this run).
        let title = c.name;
        const collides = t => allTitles.has(t) || plannedTitles.has(t);
        if (collides(title)) {
            const cityPart = c.city ? `${c.city}, ${abbr}` : abbr;
            title = `${c.name} — ${cityPart}`;
            // If still colliding, leave as-is (best effort); TiddlyWiki audit
            // will catch the rare double-collision.
        }

        // Tags: [[countyTitle]] [[Closets]]; insert [[Statewide]] before
        // [[Closets]] if served counties cover >75% of the state.
        const countyTitle = fips ? (fipsToCountyTitle[fips] || "") : "";
        const served = Array.isArray(c.counties_served) ? c.counties_served : [];
        const stateTotal = allStateFips(abbr).length;
        const isStatewide = stateTotal > 0 && served.length / stateTotal > 0.75;

        const tagParts = [];
        if (countyTitle) tagParts.push(`[[${countyTitle}]]`);
        if (isStatewide) tagParts.push(`[[Statewide]]`);
        tagParts.push(`[[Closets]]`);
        const tags = tagParts.join(" ");

        // gislink / fips only when the closet has a 5-digit fips.
        let gislink = "";
        if (fips) {
            const next = (maxMaByFips[fips] || 0) + 1;
            maxMaByFips[fips] = next;
            gislink = `${fips}-MA-${next}`;
        } else {
            noFipsButCreated.push(c.name);
        }

        // --- assemble field block (mirror Bundles of Hope) --------------
        const F = [];
        F.push(`title: ${title}`);
        F.push(`created: ${STAMP}`);
        F.push(`modified: ${STAMP}`);
        F.push(`tags: ${tags}`);
        F.push(`type: text/vnd.tiddlywiki`);
        if (gislink) F.push(`gislink: ${gislink}`);
        if (fips) F.push(`fips: ${fips}`);
        F.push(`program-name: ${c.name}`);
        F.push(`program-type: ${c.type || "Foster Closet"}`);
        F.push(`program-address: ${c.address && c.city ? c.address.replace(new RegExp(`,?\\s*${escapeRe(c.city)}.*$`), "") : (c.street_address || "")}`);
        F.push(`program-city: ${c.city || ""}`);
        F.push(`program-state: ${c.state || abbr}`);
        F.push(`program-zip: ${c.zip || ""}`);
        F.push(`program-phone: ${c.phone || ""}`);
        F.push(`program-website: ${c.website || ""}`);
        F.push(`program-email: ${c.email || ""}`);
        F.push(`counties-served: ${c.counties_named || ""}`);
        F.push(`region: ${isStatewide ? "Statewide" : (c.region || "")}`);
        F.push(`items-provided: ${c.items_provided || ""}`);
        F.push(`hours: ${c.hours || ""}`);
        F.push(`latitude: 0`);
        F.push(`longitude: 0`);

        // --- body (mirror Bundles of Hope; skip empty table rows) -------
        const B = [];
        B.push("");
        B.push(`! ${c.name}`);
        B.push("");
        B.push(`{{||$:/templates/material-assistance-info}}`);
        B.push("");
        const fullAddr = buildFullAddress(c);
        if (fullAddr) B.push(`|!Address |${fullAddr} |`);
        if (c.phone) B.push(`|!Phone |${c.phone} |`);
        if (c.website) B.push(`|!Website |[[${c.website}|${c.website}]] |`);
        if (c.counties_named) B.push(`|!Counties Served |${c.counties_named} |`);
        if (c.items_provided) B.push(`|!Items Provided |${c.items_provided} |`);
        if (c.hours) B.push(`|!Hours |${c.hours} |`);
        if ((c.notes || "").trim()) {
            B.push("");
            B.push(`!! About`);
            B.push("");
            B.push(c.notes.trim());
        }

        const content = F.join("\n") + "\n" + B.join("\n") + "\n";

        const fname = safeFilename(title) + ".tid";
        const destDir = path.join(MA_DIR, abbr);
        const dest = path.join(destDir, fname);

        plannedTitles.add(title);
        allTitles.add(title);

        created.push({ title, abbr, fips, gislink, dest, content });

        if (!DRY_RUN) {
            fs.mkdirSync(destDir, { recursive: true });
            fs.writeFileSync(dest, content, "utf8");
        }
    }

    // --- report ---------------------------------------------------------
    const byState = {};
    for (const c of created) byState[c.abbr] = (byState[c.abbr] || 0) + 1;

    let md = `# Closet Tiddlers Report\n\n`;
    md += `Generated: 2026-06-11${DRY_RUN ? " (DRY RUN — no files written)" : ""}\n\n`;
    md += `## Totals\n\n`;
    md += `- Cards created: **${created.length}**\n`;
    md += `- Skipped (card already exists): **${skippedExisting.length}**\n`;
    md += `- Created without fips/gislink (wiki-only, no map marker): **${noFipsButCreated.length}**\n\n`;
    md += `## Per-state created\n\n`;
    md += `| State | Created |\n|-------|---------|\n`;
    for (const abbr of Object.keys(byState).sort()) md += `| ${abbr} | ${byState[abbr]} |\n`;
    md += `\n`;
    if (created.length) {
        md += `## Created cards\n\n`;
        for (const c of created) {
            md += `- **${c.abbr}** ${c.title}${c.gislink ? ` (gislink ${c.gislink})` : " (no gislink)"}\n`;
        }
        md += `\n`;
    }
    if (noFipsButCreated.length) {
        md += `## Wiki-only (no 5-digit fips → no gislink, excluded from map)\n\n`;
        for (const n of noFipsButCreated) md += `- ${n}\n`;
        md += `\n`;
    }

    if (!DRY_RUN) {
        fs.writeFileSync(REPORT, md, "utf8");
        console.log(`Report: ${path.relative(ROOT, REPORT)}`);
    } else {
        console.log(`[dry-run] report NOT written. Preview:\n`);
        console.log(md);
        if (created[0]) {
            console.log(`--- sample card (${created[0].title}) ---`);
            console.log(created[0].content);
        }
    }

    console.log("=== SUMMARY ===");
    console.log(`Created: ${created.length}  Skipped-existing: ${skippedExisting.length}  Wiki-only(no fips): ${noFipsButCreated.length}`);
    for (const abbr of Object.keys(byState).sort()) console.log(`  ${abbr}: ${byState[abbr]}`);
}

function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

// Build a full address string for the table row, like the sample
// ("1430 ... Blvd, Birmingham, AL 35203"). closets-data already stores a
// composite `address`; fall back to assembling from parts.
function buildFullAddress(c) {
    if (c.address && /[,]/.test(c.address)) return c.address;
    const parts = [];
    const street = c.street_address || c.address || "";
    if (street) parts.push(street);
    const cityStateZip = [c.city, c.state, c.zip].filter(Boolean).join(c.zip ? " " : ", ");
    // join city, state with comma; state-zip with space
    let tail = "";
    if (c.city) tail += c.city;
    if (c.state) tail += (tail ? ", " : "") + c.state;
    if (c.zip) tail += (tail ? " " : "") + c.zip;
    if (tail) parts.push(tail);
    return parts.join(", ");
}

main();
