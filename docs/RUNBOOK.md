# Runbook

Build, deploy, secrets, infrastructure, and what to do when something breaks.

---

## 1. Infrastructure at a glance

| Thing | Where | Id / URL |
|---|---|---|
| Hosting | **Netlify** | site `a1abfc7b-68f5-4ff9-b373-2a2497e0d9bf` → vegavault.netlify.app |
| Code | **GitLab** | `gitlab.com/teluric/vegavault` (branch `main`) — contains `git/` only |
| Database + chat | **Supabase** | project `uap-atlas` = `sdrueohedxvmagtrfmfd` (us-west-1) |
| Globe assets | **Cesium Ion** | account `troy_teluric`, token named **`vegavault`** (aud=`vegavault`) |
| Basemap | **Stadia Maps** | properties **VegaVault** (94467 → vegavault.io) and **VegaVault Netlify** (94472 → vegavault.netlify.app) |
| LLM | **Anthropic** | personal account; key stored as the `ANTHROPIC_API_KEY` Supabase secret |

---

## 2. Build

### Frontend — no build
`git/` is published as-is (`netlify.toml`: `command = ""`, `skip_processing = true`). Edit and reload.

```bash
cd git && python -m http.server 8080
```

### Rebuilding the wiki
Any change under `wiki-folder/tiddlers/` requires this. It bakes the tiddlers into
`git/vegavaultwiki.html` and strips the admin UI.

```powershell
& "C:\Users\rtnal\Nextcloud\teluric\vegavault\wiki-folder\build-local.ps1"
```

> **Gotcha:** run it from **PowerShell**. Invoking it from bash (`powershell -File ...`) can fail silently and
> leave you testing a stale wiki. Always confirm afterwards:
> ```powershell
> Select-String -Path git\vegavaultwiki.html -Pattern "<something you just added>"
> ```

### Rebuilding data
See [DATA.md](DATA.md#3-the-pipeline). Always check `newMints: 0`, always push to Supabase after.

---

## 3. Deploy

**Always deploy through `scripts/deploy.mjs`.** It writes the manifest that makes the deploy authoritative —
see the warning below for why this is not optional.

```bash
node scripts/deploy.mjs                  # writes git/netlify-manifest.txt, prints the next step
```

Then get the signed one-shot command from the Netlify MCP `deploy-site` tool and either run it from `git/`, or
hand it straight to the script:

```bash
node scripts/deploy.mjs --run 'npx -y @netlify/mcp@latest --site-id a1abfc7b-… --proxy-path "<signed url>"'
```

Commit and push as usual (GitLab is **not** wired to Netlify CI — pushing does not deploy):

```bash
git add -A && git commit -m "…"          # NO Claude/Anthropic attribution in commit messages
git push origin main
```

> ### Why the manifest exists — Netlify's workspace is sticky
>
> Netlify's build workspace (`/opt/build/repo`) **persists between deploys**, and the upload is unpacked *on top
> of it*. A file you delete locally therefore **keeps living in that workspace and keeps being served — forever.**
> This is not theory: `dashboard.html`, `dashboard.js` and two fcATLAS-era icons were still live for days after
> deletion, across several clean deploys, and the site kept serving old branding.
>
> The fix (D-013): `scripts/deploy.mjs` writes `git/netlify-manifest.txt` — exactly the files we intend to
> publish — and `git/netlify-prune.mjs` runs as the build command and **deletes anything else** from the
> workspace. What is on disk is what goes live, deletions included.
>
> **Fail-safe:** a missing, truncated, or implausible manifest **fails the build**. It will never guess. If you
> see `[prune] FATAL`, you deployed without `scripts/deploy.mjs` — re-run it.
>
> Neither the manifest nor the pruner is published (the pruner removes them last).

> **Gotcha:** the signed URL sometimes contains a double slash (`netlify-mcp.netlify.app//proxy/`), which 404s.
> Fix it to a single slash before running.

### Post-deploy smoke test
```bash
curl -s -o /dev/null -w "%{http_code}\n" https://vegavault.netlify.app/
curl -s -o /dev/null -w "%{http_code}\n" -H "Referer: https://vegavault.netlify.app/" \
  "https://tiles.stadiamaps.com/tiles/alidade_smooth_dark/3/2/3.png"     # must be 200, not 401
curl -s -X POST https://sdrueohedxvmagtrfmfd.supabase.co/functions/v1/chat-agent \
  -H "Content-Type: application/json" -d '{"message":"How many records are in the archive?"}'
```

---

## 4. Secrets & keys

| Secret | Lives in | Notes |
|---|---|---|
| `ANTHROPIC_API_KEY` | Supabase → Edge Functions → Secrets | **Server-side only.** Without it the chat returns an honest 503. |
| Supabase `service_role` | Supabase dashboard | Never ships to the client. Used by the edge function and push scripts. |
| Supabase `anon` key | **embedded in the client** | Safe *only because* anon is SELECT-only — see §5. |
| Cesium Ion token | embedded in `git/vegavault.js:5` | Public by design. Scopes: `assets:read`, `geocode`, `assets:limited-list`. |
| Stadia | **no key** | Auth is by Referer domain allowlist. |

**Supabase secret values cannot be read back** — the dashboard and the Management API return only a SHA256
digest. If you need the value, you must have it elsewhere or mint a new one.

---

## 5. Database security posture — apply to EVERY new table

Postgres default grants make a new table **anon-writable**. RLS alone does **not** save you.

```sql
alter table public.<t> enable row level security;
revoke insert, update, delete on public.<t> from anon, authenticated;
grant select on public.<t> to anon;            -- or expose a view instead
```

Seed scripts use **grant → seed → revoke** and must leave the grants revoked. Verify after any seeding:

```sql
select grantee, privilege_type from information_schema.role_table_grants
where table_name = '<t>' and grantee in ('anon','authenticated');
-- expect: SELECT only
```

---

## 6. Common failures

### The globe is blank / basemap missing
Stadia tiles are returning **401** → the domain is not allowlisted.
Fix: client.stadiamaps.com → Manage Properties → the relevant property → Add Domain.
**Free plan is one domain per property** — a new domain means a new property. Verify:
```bash
curl -s -o /dev/null -w "%{http_code}\n" -H "Referer: https://<domain>/" \
  "https://tiles.stadiamaps.com/tiles/alidade_smooth_dark/3/2/3.png"   # want 200
```

### Terrain/pins missing, Ion errors in console
The Cesium Ion token is wrong/expired. Check `git/vegavault.js:5`; the JWT's `aud` must be `vegavault`.
Mint a new one at ion.cesium.com/tokens (scopes `assets:read` + `geocode`).

### The chat says "ARCHIVIST is offline"
`ANTHROPIC_API_KEY` is unset (503). Set it in Supabase → Edge Functions → Secrets. That message is
*deliberate* — it does not pretend to work.

### The chat answers "No result — the archive query returned nothing usable"
The model burned its tool rounds without producing text. Historically caused by a tool that could not express
the question (e.g. no `class_code` filter, so it free-text-searched "class D" forever). Look at the tool
schemas in `supabase/functions/chat-agent/index.ts` before blaming the model. The loop now forces a final
answer with `tool_choice:none` when rounds run out.

### A card contradicts its pin
The static files and Supabase have diverged. Rebuild the source, then **push to Supabase**.

### Cards stopped materializing
Open the console in the *iframe*. Likely: Supabase REST 4xx (check anon SELECT grant), or a JS error in
`parent-message-handler`. Every fetch is promise-cached per gislink and deletes its promise on failure so a
retry is possible.

### The wiki looks stale after an edit
You edited `wiki-folder/tiddlers/…` but did not rebuild, or the build silently failed. See §2.

---

## 7. Driving the third-party dashboards (Supabase / Stadia / Ion)

These need a logged-in browser. The user's real browser is **Vivaldi** (the many `msedge.exe` processes are
system WebView2 — not the browser).

- **Playwright does not work with Vivaldi** (launch/attach hangs). Use raw CDP: spawn Vivaldi with
  `--remote-debugging-port=9333 --remote-allow-origins=*`, talk to the page target's `webSocketDebuggerUrl`.
- Use the **`ws` package**, not Node's built-in `WebSocket` — the built-in sends an `Origin` header that
  DevTools rejects, closing the socket.
- **Do not call `Page.enable`/`Runtime.enable`** — Vivaldi's page target never answers them.
  `Page.navigate` / `Runtime.evaluate` / `Input.*` / `Page.captureScreenshot` all work without them.
- Copy the profile to a temp dir first so the live session is untouched; **shred it afterwards** (it holds
  session cookies).
- Modern dashboard forms (Vue/React/web components) **ignore synthetic value-setting** — the Save button stays
  disabled. Click the field and send **real keystrokes**.
- Cesium Ion's token UI is inside a **shadow DOM**; pierce it with a recursive `deepAll()`. Its API needs an
  `x-cesium-csrf` header for POST (unreadable), but `GET /v2/tokens` works on the session cookie — so
  *create* in the UI and *read the value back* via the API.
- Supabase: read/write secrets via `https://api.supabase.com/v1/projects/<ref>/secrets` using the dashboard's
  own bearer JWT from `localStorage['supabase.dashboard.auth.token']`.

---

## 8. Standing manual items

- [ ] **vegavault.io DNS** → point at Netlify, add the custom domain in the Netlify UI.
- [ ] **Link GitLab → Netlify** so pushes deploy automatically (today it is push *and* deploy).
