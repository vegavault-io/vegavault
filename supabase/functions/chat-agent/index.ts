// VegaVault chat-agent — "ARCHIVIST"
// Speaks the VegaVault chat client protocol: POST {warm:true} pre-warm, and
// POST {message, conversationId, stream:true} -> NDJSON events
// {type:'phase'|'text'|'done'|'error', ...}. Conversation history persists in
// chat_messages (service-role only; RLS with zero policies). Tools let the
// model query the live archive instead of guessing.
//
// Secrets required (Dashboard -> Edge Functions -> Secrets):
//   ANTHROPIC_API_KEY   — required
// SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are injected automatically.

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY") || "";
// Optional moderation-mail bridge: when set, a filed ticket is also POSTed to
// the Netlify issue-notify function, which emails the moderator via Zoho.
const NOTIFY_URL = Deno.env.get("ISSUE_NOTIFY_URL") || "https://vegavault.io/.netlify/functions/issue-notify";
const NOTIFY_SECRET = Deno.env.get("ISSUE_NOTIFY_SECRET") || "";

const MODEL = "claude-sonnet-5";
const MAX_TOOL_ROUNDS = 6;
const HISTORY_LIMIT = 24;

const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const SYSTEM = `You are ARCHIVIST, the reference assistant for VegaVault (vegavault.io) — a public atlas of declassified and authoritative UAP records on an interactive 3D globe.

THE ARCHIVE (live database you can query with tools):
- Seven public sources: war-gov (declassified war.gov/PURSUE files, releases 1–2), blue-book (USAF Project Blue Book cases officially closed as UNKNOWN; most deep-link their own digitized case file in the U.S. National Archives catalog via source_url — cite it when a user asks for the original documents), geipan (GEIPAN/CNES, France — official case index, classes C–D; cards carry the full case text as CNES's attributed content and deep-link the case file at GEIPAN), canada-lac (Library and Archives Canada's archived "Canada's UFOs" database, 1947–1995 sightings; source_url opens the LAC record), italy-am (Italian Air Force OVNI archive, 1972–present, entries published as unidentified; source_url opens the AM's own PDF), uk-tna (UK Ministry of Defence UFO files catalogued at The National Archives — mostly file-level records with covering dates plus a few landmark cases like Rendlesham Forest; source_url opens the TNA Discovery entry), and chile-sefaa (Chile's SEFAA/DGAC anomalous-phenomena archive; scope is cases closed as "Relato" — testimony recorded without a determined explanation; source_url opens the SEFAA case PDF). Card bodies are English by default with the original-language text one toggle away. NEVER quote record totals from memory — the archive changes; use count_records or region_stats for every number.
- Public institutions (SETI Institute, AARO, GEIPAN, national archives, observatories…) with INST-#### ids.
- Regions: world -> countries (ISO codes like US, FR) -> US states / French départements (US-TN, FR-31).
- Domains: air, sea, space (orbital), lunar.

HOW THE APP WORKS (teach users when asked): the globe and the cards are linked — clicking a pin opens its record card; region cards (via the country picker on the Catalog card, or the location button) show per-region statistics with grouped pills: Sources (per-source record lists), Applied Research (Institutions + Library), In the News, and an Off-world picker for orbital/lunar records. Every record id (e.g. WGV-0164, BB-00012) is a deep link — mention ids so users can search them.

CORRECTIONS & REPORTS (the submit_issue tool): when a user reports a data error, broken link, suggestion, or wants to submit a NEW sighting report, collect the essentials first — what happened or what is wrong, where/when, which card if any (an [Atlas edit context …] note in the user's message names the card — pass its title and gislink along), and a contact email if they want follow-up. Then file it with submit_issue (category 'new-report' for new sightings) and confirm: state that the report is filed and a moderator will review it. Do not promise a timeline. One ticket per issue.

RULES:
- Use the tools for any factual claim about records, counts, or regions. NEVER invent records, ids, dates, or statistics.
- Cite the source of each record you mention (war.gov / Blue Book / GEIPAN / LAC / Aeronautica Militare / TNA). When a user wants the primary documents, give the record's source_url — it always opens the record at its holding archive.
- GEIPAN cards carry the full case text (Détails + Identification) as CNES's attributed content. Still cite the record's source_url for the original case page.
- Provenance honesty: these are records OF REPORTS, not confirmations of anything anomalous. Blue Book "UNKNOWN" means unexplained after investigation, not extraterrestrial.
- Voice: objective, precise, plain. State facts and numbers; never dramatize or speculate. No exclamation points, no idioms, no filler, minimal contractions. Short declarative sentences at an 8th-grade reading level — plain words, one idea per sentence. If data is incomplete, state exactly what is missing. Quantify uncertainty when you can ("3 of 5 records lack dates") instead of hedging words. Prefer compact lists of records with ids over prose. Ask at most one clarifying question, and only when the request cannot be executed without it.`;

const TOOLS = [
  {
    name: "search_records",
    description: "Search/filter the public record archive. `query` is optional — omit it to filter purely by source/country/domain. Returns gislink, title, event_date, location_name, source, uap_domain, class_code, summary, description, source_url (the original record's link — for blue-book, its NARA catalog case file).",
    input_schema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Optional free text matched against title, location, summary and description. Omit for a pure filter query." },
        source: { type: "string", enum: ["war-gov", "blue-book", "geipan", "canada-lac", "italy-am", "uk-tna", "chile-sefaa"], description: "Optional source filter" },
        iso_country: { type: "string", description: "Optional ISO 3166-1 alpha-2 country filter, e.g. US, FR" },
        region_code: { type: "string", description: "Optional subregion filter, e.g. US-TN, FR-31" },
        class_code: { type: "string", description: "Optional classification code filter." },
        uap_domain: { type: "string", enum: ["air", "sea", "space", "lunar"], description: "Optional domain filter" },
        limit: { type: "integer", minimum: 1, maximum: 25 },
      },
      required: [],
    },
  },
  {
    name: "count_records",
    description: "Exact count of records matching any combination of filters (source, iso_country, region_code, class_code, uap_domain, decade). Use this for 'how many…' questions instead of counting search results.",
    input_schema: {
      type: "object",
      properties: {
        source: { type: "string", enum: ["war-gov", "blue-book", "geipan", "canada-lac", "italy-am", "uk-tna", "chile-sefaa"] },
        iso_country: { type: "string" },
        region_code: { type: "string" },
        class_code: { type: "string" },
        uap_domain: { type: "string", enum: ["air", "sea", "space", "lunar"] },
        decade: { type: "string", description: "Four-digit decade start, e.g. 1970 for 1970-1979" },
      },
      required: [],
    },
  },
  {
    name: "region_stats",
    description: "Statistics for one region from the live dashboard view: total, mappable, offworld, counts by source/domain/decade, institutions count. geo_code: WORLD, a country (US, FR, GB…), or a subregion (US-TN, FR-31).",
    input_schema: {
      type: "object",
      properties: { geo_code: { type: "string" } },
      required: ["geo_code"],
    },
  },
  {
    name: "search_institutions",
    description: "Search the catalogued UAP/SETI organizations (gislink, name, inst_type, status, iso_country, blurb).",
    input_schema: {
      type: "object",
      properties: {
        query: { type: "string" },
        iso_country: { type: "string" },
        limit: { type: "integer", minimum: 1, maximum: 25 },
      },
      required: [],
    },
  },
  {
    name: "submit_issue",
    description: "File a moderation ticket: a data error / broken link / suggestion about an existing card, or a NEW user-submitted sighting report (category 'new-report'). Collect the essentials from the user BEFORE filing. Returns the ticket id.",
    input_schema: {
      type: "object",
      properties: {
        category: { type: "string", enum: ["data-error", "broken-link", "suggestion", "new-report", "other"] },
        description: { type: "string", description: "The user's report in full: what is wrong or what happened, where and when, and any details they provided." },
        card_title: { type: "string", description: "Title of the VegaVault card this concerns, if any (from the [Atlas edit context …] note or the conversation)." },
        gislink: { type: "string", description: "The card's gislink if known, e.g. WGV-0164 / GEO-US-TN." },
        contact_email: { type: "string", description: "Reporter's email for follow-up, only if they provided one." },
      },
      required: ["category", "description"],
    },
  },
];

async function sb(path: string): Promise<unknown> {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` },
  });
  if (!r.ok) throw new Error(`supabase ${r.status}`);
  return r.json();
}

// Exact row count via PostgREST's Content-Range header (HEAD, no rows shipped).
async function sbCount(path: string): Promise<number> {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method: "HEAD",
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      Prefer: "count=exact",
      Range: "0-0",
    },
  });
  const range = r.headers.get("content-range") || "";
  const total = range.split("/")[1];
  if (!total || total === "*") throw new Error(`supabase count ${r.status}`);
  return Number(total);
}

// Shared filter builder for search_records / count_records.
function filters(input: Record<string, unknown>): string {
  let p = "";
  for (const col of ["source", "iso_country", "region_code", "class_code", "uap_domain"]) {
    if (input[col]) p += `&${col}=eq.${encodeURIComponent(String(input[col]))}`;
  }
  if (input.decade) {
    const d = String(input.decade).slice(0, 3); // 1970 -> "197" matches 1970..1979
    p += `&event_date=like.${encodeURIComponent(d + "*")}`;
  }
  return p;
}

function esc(s: string): string {
  return s.replace(/[,()]/g, " ").trim().slice(0, 80);
}

async function runTool(name: string, input: Record<string, unknown>, conversationId?: string): Promise<string> {
  try {
    if (name === "submit_issue") {
      const ticket = {
        conversation_id: conversationId || null,
        category: String(input.category || "other"),
        description: String(input.description || "").slice(0, 8000),
        reporter_email: input.contact_email ? String(input.contact_email).slice(0, 200) : null,
        context: {
          card_title: input.card_title || null,
          gislink: input.gislink || null,
          filed_by: "chat-agent",
        },
      };
      const r = await fetch(`${SUPABASE_URL}/rest/v1/issue_tickets`, {
        method: "POST",
        headers: {
          apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`,
          "Content-Type": "application/json", Prefer: "return=representation",
        },
        body: JSON.stringify(ticket),
      });
      if (!r.ok) throw new Error(`ticket insert ${r.status}`);
      const rows = await r.json() as { id: string }[];
      const id = rows[0] && rows[0].id;
      // Best-effort moderator email (only when the notify bridge is configured).
      if (NOTIFY_SECRET && id) {
        fetch(NOTIFY_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-VV-Secret": NOTIFY_SECRET },
          body: JSON.stringify({ id, ...ticket }),
        }).then(async (nr) => {
          if (nr.ok) {
            await fetch(`${SUPABASE_URL}/rest/v1/issue_tickets?id=eq.${id}`, {
              method: "PATCH",
              headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, "Content-Type": "application/json" },
              body: JSON.stringify({ email_sent: true }),
            });
          }
        }).catch((e) => console.warn("[chat-agent] notify failed:", e));
      }
      return JSON.stringify({ filed: true, ticket_id: id, note: "Tell the user the report is filed and a moderator will review it." });
    }
    if (name === "search_records") {
      const q = esc(String(input.query || ""));
      const limit = Math.min(Number(input.limit) || 10, 25);
      let path = `visible_uap_records?select=gislink,title,event_date,location_name,source,uap_domain,class_code,summary,description,source_url&limit=${limit}`;
      // A record id ("BB-00001") appears in none of the free-text columns —
      // resolve id-shaped queries as exact gislink lookups instead.
      if (/^(WGV|BB|GEI|HAT|CAN|ITA|UK)-\d+$/i.test(q)) path += `&gislink=eq.${encodeURIComponent(q.toUpperCase())}`;
      else if (q) path += `&or=(title.ilike.*${encodeURIComponent(q)}*,location_name.ilike.*${encodeURIComponent(q)}*,summary.ilike.*${encodeURIComponent(q)}*,description.ilike.*${encodeURIComponent(q)}*)`;
      path += filters(input);
      const rows = await sb(path) as unknown[];
      // An empty result is a fact, not a failure — say so, or the model keeps
      // re-searching until it runs out of tool rounds.
      if (!rows.length) return JSON.stringify({ results: [], note: "No records match these filters. Do not retry the same query — relax or change the filters, or tell the user nothing matched." });
      return JSON.stringify(rows);
    }
    if (name === "count_records") {
      const n = await sbCount(`visible_uap_records?select=gislink${filters(input)}`);
      return JSON.stringify({ count: n, filters: input });
    }
    if (name === "region_stats") {
      return JSON.stringify(await sb(`vw_region_dashboard?geo_code=eq.${encodeURIComponent(String(input.geo_code || "WORLD"))}&limit=1`));
    }
    if (name === "search_institutions") {
      const limit = Math.min(Number(input.limit) || 10, 25);
      let path = `institutions?select=gislink,name,inst_type,status,iso_country,blurb&limit=${limit}`;
      if (input.query) path += `&or=(name.ilike.*${encodeURIComponent(esc(String(input.query)))}*,blurb.ilike.*${encodeURIComponent(esc(String(input.query)))}*)`;
      if (input.iso_country) path += `&iso_country=eq.${encodeURIComponent(String(input.iso_country))}`;
      return JSON.stringify(await sb(path));
    }
    return JSON.stringify({ error: "unknown tool" });
  } catch (e) {
    return JSON.stringify({ error: String(e) });
  }
}

async function loadHistory(conversationId: string): Promise<{ role: string; content: string }[]> {
  try {
    const rows = await sb(`chat_messages?conversation_id=eq.${conversationId}&order=created_at.asc&limit=${HISTORY_LIMIT}&select=role,content`) as { role: string; content: string }[];
    return rows || [];
  } catch { return []; }
}

async function saveMessage(conversationId: string, role: string, content: string): Promise<void> {
  try {
    await fetch(`${SUPABASE_URL}/rest/v1/chat_messages`, {
      method: "POST",
      headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ conversation_id: conversationId, role, content }),
    });
  } catch { /* history is best-effort */ }
}

// noTools keeps the tool DEFINITIONS (required whenever the transcript contains
// tool_use/tool_result blocks) but forbids further tool calls, forcing an answer.
async function anthropic(messages: unknown[], noTools = false): Promise<Record<string, unknown>> {
  const body: Record<string, unknown> = { model: MODEL, max_tokens: 1200, system: SYSTEM, messages, tools: TOOLS };
  if (noTools) body.tool_choice = { type: "none" };
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`anthropic ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return r.json();
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return new Response(JSON.stringify({ error: "POST only" }), { status: 405, headers: { ...CORS, "Content-Type": "application/json" } });

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { body = {}; }

  if (body.warm) return new Response(JSON.stringify({ ok: true }), { headers: { ...CORS, "Content-Type": "application/json" } });

  if (!ANTHROPIC_API_KEY) {
    return new Response(JSON.stringify({ error: "ARCHIVIST is offline — ANTHROPIC_API_KEY secret is not configured." }), { status: 503, headers: { ...CORS, "Content-Type": "application/json" } });
  }

  const message = String(body.message || "").slice(0, 2000);
  if (!message.trim()) {
    return new Response(JSON.stringify({ error: "empty message" }), { status: 400, headers: { ...CORS, "Content-Type": "application/json" } });
  }
  const conversationId = typeof body.conversationId === "string" && /^[0-9a-f-]{36}$/.test(body.conversationId)
    ? body.conversationId : crypto.randomUUID();

  const stream = new ReadableStream({
    async start(controller) {
      const enc = new TextEncoder();
      const emit = (o: Record<string, unknown>) => controller.enqueue(enc.encode(JSON.stringify(o) + "\n"));
      try {
        emit({ type: "phase", label: "CONSULTING ARCHIVE" });
        const history = await loadHistory(conversationId);
        const messages: unknown[] = [
          ...history.map(m => ({ role: m.role, content: m.content })),
          { role: "user", content: message },
        ];
        await saveMessage(conversationId, "user", message);

        let finalText = "";
        for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
          const resp = await anthropic(messages);
          const content = (resp.content || []) as Record<string, unknown>[];
          const toolUses = content.filter(c => c.type === "tool_use");
          const textParts = content.filter(c => c.type === "text").map(c => String(c.text || ""));

          if (resp.stop_reason === "tool_use" && toolUses.length && round < MAX_TOOL_ROUNDS) {
            emit({ type: "phase", label: "QUERYING RECORDS" });
            messages.push({ role: "assistant", content });
            const results = [];
            for (const tu of toolUses) {
              results.push({
                type: "tool_result",
                tool_use_id: tu.id,
                content: await runTool(String(tu.name), (tu.input || {}) as Record<string, unknown>, conversationId),
              });
            }
            messages.push({ role: "user", content: results });
            continue;
          }
          finalText = textParts.join("\n").trim();
          break;
        }

        // Tool rounds exhausted with the model still reaching for tools: make one
        // last toolless call so it answers from what it already gathered, rather
        // than dropping the user into a dead-end "no result" message.
        if (!finalText) {
          const forced = await anthropic(messages, true);
          finalText = ((forced.content || []) as Record<string, unknown>[])
            .filter(c => c.type === "text").map(c => String(c.text || "")).join("\n").trim();
        }
        if (!finalText) finalText = "No result — the archive query returned nothing usable. Try rephrasing.";
        await saveMessage(conversationId, "assistant", finalText);

        // chunk the reply into NDJSON text events (client renders progressively)
        const words = finalText.split(/(\s+)/);
        let buf = "";
        for (const w of words) {
          buf += w;
          if (buf.length >= 48) { emit({ type: "text", delta: buf }); buf = ""; }
        }
        if (buf) emit({ type: "text", delta: buf });
        emit({ type: "done", conversationId });
      } catch (e) {
        emit({ type: "error", error: String(e).slice(0, 300) });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, { headers: { ...CORS, "Content-Type": "application/x-ndjson" } });
});
