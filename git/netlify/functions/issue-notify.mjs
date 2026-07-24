// Vega Vault issue-notify - moderation email for chat-filed issue tickets.
//
// Called by the chat-agent edge function (service role) right after it inserts
// an issue_tickets row:
//   POST /.netlify/functions/issue-notify
//   X-VV-Secret: <ISSUE_NOTIFY_SECRET>
//   { id, category, description, reporter_email, context: {card_title, gislink} }
//
// Sends the ticket to the moderator mailbox via Zoho SMTP (nodemailer) with a
// Supabase dashboard deep link for review. Status changes happen in the
// dashboard — this function only notifies.
//
// Env (Netlify site settings):
//   ISSUE_NOTIFY_SECRET  — shared secret; requests without it are rejected
//   ZOHO_SMTP_HOST       — smtppro.zoho.com
//   ZOHO_SMTP_PORT       — 465
//   ZOHO_SMTP_USER       - the authenticating Zoho mailbox (the account that
//                          team@vegavault.io is a mailbox on, or an alias of)
//   ZOHO_SMTP_PASSWORD   — Zoho app-specific password for that mailbox
//   MAIL_FROM            - From address (team@vegavault.io)
//   MOD_EMAIL            — where tickets go (defaults to MAIL_FROM/ZOHO_SMTP_USER)

import nodemailer from "nodemailer";

const DASH = "https://supabase.com/dashboard/project/sdrueohedxvmagtrfmfd/editor";

const escapeHtml = (s) => String(s == null ? "" : s)
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export default async (req) => {
  if (req.method !== "POST") return new Response("POST only", { status: 405 });

  const secret = process.env.ISSUE_NOTIFY_SECRET || "";
  if (!secret || req.headers.get("x-vv-secret") !== secret) {
    return new Response(JSON.stringify({ error: "unauthorized" }), { status: 401 });
  }
  const { ZOHO_SMTP_HOST, ZOHO_SMTP_PORT, ZOHO_SMTP_USER, ZOHO_SMTP_PASSWORD, MAIL_FROM, MOD_EMAIL } = process.env;
  if (!ZOHO_SMTP_HOST || !ZOHO_SMTP_USER || !ZOHO_SMTP_PASSWORD) {
    return new Response(JSON.stringify({ error: "smtp not configured" }), { status: 503 });
  }

  let t;
  try { t = await req.json(); } catch { return new Response("bad json", { status: 400 }); }
  const ctx = t.context || {};

  const transporter = nodemailer.createTransport({
    host: ZOHO_SMTP_HOST,
    port: Number(ZOHO_SMTP_PORT || 465),
    secure: Number(ZOHO_SMTP_PORT || 465) === 465,
    auth: { user: ZOHO_SMTP_USER, pass: ZOHO_SMTP_PASSWORD },
  });

  const rows = [
    ["Ticket", t.id],
    ["Category", t.category],
    ["Card", ctx.card_title || "—"],
    ["Gislink", ctx.gislink || "—"],
    ["Reporter email", t.reporter_email || "— (none given)"],
  ].map(([k, v]) =>
    `<tr><td style="padding:4px 12px 4px 0;color:#666;white-space:nowrap;vertical-align:top;">${k}</td><td style="padding:4px 0;">${escapeHtml(v)}</td></tr>`
  ).join("");

  const html = `
    <div style="font-family:system-ui,sans-serif;font-size:14px;color:#222;max-width:640px;">
      <h2 style="font-size:16px;">Vega Vault - new ${escapeHtml(t.category)} ticket</h2>
      <table style="border-collapse:collapse;">${rows}</table>
      <h3 style="font-size:14px;margin:16px 0 6px;">Report</h3>
      <div style="white-space:pre-wrap;border-left:3px solid #FFB000;padding:6px 10px;background:#faf7ef;">${escapeHtml(t.description)}</div>
      <p style="margin-top:18px;">
        <a href="${DASH}" style="background:#1a1a1a;color:#FFB000;padding:8px 14px;border-radius:4px;text-decoration:none;">Review in Supabase (issue_tickets)</a>
      </p>
      <p style="color:#888;font-size:12px;">Set status to in_progress / resolved / dismissed on the row when handled.
      ${ctx.gislink ? `Card: <a href="https://vegavault.io/#flyto-record:${encodeURIComponent(ctx.gislink)}">${escapeHtml(ctx.gislink)}</a>` : ""}</p>
    </div>`;

  try {
    await transporter.sendMail({
      from: `Vega Vault Tickets <${MAIL_FROM || ZOHO_SMTP_USER}>`,
      to: MOD_EMAIL || MAIL_FROM || ZOHO_SMTP_USER,
      replyTo: t.reporter_email || undefined,
      subject: `[Vega Vault ${t.category}] ${(ctx.card_title || t.description || "").slice(0, 80)}`,
      html,
    });
    return new Response(JSON.stringify({ sent: true }), { headers: { "Content-Type": "application/json" } });
  } catch (e) {
    console.error("[issue-notify] send failed:", e);
    return new Response(JSON.stringify({ error: String(e.message || e) }), { status: 502 });
  }
};
