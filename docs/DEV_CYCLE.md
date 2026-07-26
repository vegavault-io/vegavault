# Development cycle

How a change actually gets from a one-line request to verified production in this repo.

[CONTRIBUTING.md](CONTRIBUTING.md) has the conventions and the definition of done.
[RUNBOOK.md](RUNBOOK.md) has the mechanics (build, deploy, secrets, recovery).
[DECISIONS.md](DECISIONS.md) has the why. This file has the loop that connects them, and the
failure modes that cost real time. It is written from sessions that shipped, not from theory.

---

## 1. The loop

1. **Establish ground truth.** Query the database or the DOM. Do not trust a document.
2. **Find the cause, not the symptom.** The reported thing and the broken thing are often different.
3. **Change the smallest thing that fixes the cause.**
4. **Rebuild what needs rebuilding.** `wiki-folder/` changes need `build-local.ps1`, from PowerShell.
5. **Verify by running.** Headless, against the real app, asserting on the DOM a user would see.
6. **Ship to `preprod`.** Stage explicit paths, never `git add -A`.
7. **Promote to `main` on the owner's word.** A push to `main` is a production deploy with no gate.
8. **Verify again on production.** A local pass is not a production pass.
9. **Leave the trail.** CHANGELOG entry, and an ADR for anything someone might later undo.

Steps 5 and 8 are not the same step. Step 5 catches your bug. Step 8 catches the build, the deploy,
the manifest prune, and the stale cache.

---

## 2. Working in batches

The owner sends requests in quick succession, often while a build is running, and expects them all in
production. Queue them; do not stop the loop to ship each one.

- Keep a running task list. Every request goes on it the moment it arrives.
- Group by file. Several requests usually land in the same tiddler or the same stylesheet.
- Rebuild once, verify once, ship once. The wiki build is slow; batching is the difference between
  one build and ten.
- Never drop a request because a later one arrived. If you cannot do one, say which and why.
- Verify each item individually even though you shipped them together. A batch that "looks right"
  hides the one item that regressed.

---

## 3. Establish ground truth first

Documents drift. The database and the rendered DOM do not.

| Question | Wrong source | Right source |
|---|---|---|
| Which agencies does a source carry? | a comment or a doc table | `select agency, count(*) ... group by agency` |
| How many records ship? | any hardcoded total | the Catalog card / `vw_region_dashboard` (D-078) |
| Does this record have 6 thumbnails? | the shipped JSON's shape | `jsonb_array_length(media)` on the row |
| Are these two flags different? | the filenames | `md5sum` the files |
| Is this string user visible? | it appears in the built HTML | render the page and read `innerText` |

That last row is the one that catches people. A string inside a `//` comment, a regex, an `href`, or a
`<script>` block is in the file and on no screen. A 2026-07-25 sweep found `DVIDS` at sixteen places in
`git/vegavaultwiki.html` and every one was a comment inside a `<script>`; the two that mattered were
in the tiddler source that generated the labels.

---

## 4. Verify by running

There is no test suite. Drive the real app.

```js
import { chromium } from 'file:///<repo>/node_modules/playwright-core/index.mjs';
const b = await chromium.launch({ channel: 'msedge' });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = [];
p.on('pageerror', e => errs.push(String(e)));      // ALWAYS collect these
await p.goto(BASE + '/index.html', { waitUntil: 'load' });
await p.waitForTimeout(12000);                      // Cesium + the wiki iframe need real time

// the wiki is in an IFRAME; card assertions run there, shell assertions run in the page
const wiki = () => p.frames().find(f => /vegavaultwiki/.test(f.url()));
await p.evaluate(g => window.navigateWikiByGislink(g), 'WGV-0164');
const cap = await wiki().evaluate(() => document.querySelector('.vv-card-file-cap').textContent);
```

Write the same script once and point it at both targets:

```bash
node verify.mjs                              # local, http://127.0.0.1:8090 via scripts/serve-git.mjs
VV_BASE=https://vegavault.io node verify.mjs  # production, after the deploy lands
```

Assert numbers, not vibes. `cols: 7`, `flagImgs: 0`, `scrollHeight === clientHeight`,
`gripBottom <= chatTop`, `pageerrors: 0`. A screenshot is a good second check and a bad only check;
take one when the request is about how something looks, and actually read it.

---

## 5. False failures

Every one of these produced a confident wrong conclusion before being caught. Check them before you
report a feature broken.

| Symptom | What it actually was |
|---|---|
| "The feature is missing from the DOM" | The markup is static and always present. `.chat-quickstart` exists whether or not the chat is open; test `.chat-panel.open`, not the child. |
| A grid reports the wrong column count | `querySelectorAll` picked a hidden or zero-width sibling. Filter on `getBoundingClientRect().width > 0` and scope to the open card, not the document. |
| A measured value is `""` | `getComputedStyle` was read after the element was removed. |
| The card's document panel will not open | `.vv-card-doc` is a `<details>`. Click its `<summary>`. |
| A CSS override does nothing | It sits before the base rule. At equal specificity, document order wins. Put overrides after. |
| A name never returns to its full form | The swap measured the CURRENT text. Once shortened it fits by definition. Restore the full value, then re-measure. |
| The wiki change is not in the built file | `build-local.ps1` was invoked from bash. It fails silently. Use PowerShell and grep the built file for your change. |
| A deep link does nothing | The shell consumes `location.hash`; `tm-navigate` dispatched at `rootWidget` does not reach the navigator. Use `window.navigateWikiByGislink`. |
| A deleted file is still served | Netlify's build workspace persists. `node scripts/deploy.mjs` prunes it (D-013). |
| Chat links render but do not click | Streaming replies rewrite `innerHTML` and destroy per-node handlers. Delegate from the container. |

---

## 6. Judgement rules that have paid for themselves

**A repeat bug means the previous fix's premise was wrong.** The Case chip's missing bottom border was
reported twice. The first fix (`inline-block` + `line-height`) shipped and was live for the second
report. A second attempt in the same direction would have failed the same way; the premise, that this
was a metrics problem, was wrong. It was a layout-mode problem (D-081).

**Measure, do not compute.** Anything sized by `auto-fill`, by a dragged pane, or by the iframe's
width cannot be predicted arithmetically. Ask the browser (`scrollHeight`, `getBoundingClientRect`)
and act on the answer (D-083).

**The same number in a different frame is not the same picture.** The lunar ring's 18 degrees lives in
the Moon's frame; copying that number into a camera-relative ring produced a completely different
shape. Name the frame in the constant (`EO_INCL`, not `EO_TILT`).

**Prefer the layout mode over the metric.** When a bordered box is clipped at one edge inside text, ask
whether it should be in baseline layout at all.

**Do not silently reverse an explicit owner decision.** When a new request conflicts with a recorded
one, do the part that is unambiguous, and surface the conflict instead of quietly picking a side. On
2026-07-25 "DVIDS must not show anywhere" collided with 2026-07-24 "hover should show the url it goes
to". The labels were fixed; the tooltip was raised, not reversed.

**Verify the premise of a request before acting on it.** "Make the US card three columns" turned out
to be already three columns; the real gap was that state names had no short form when the pane
narrowed. Check what is true before building what was asked for.

**A "minor" stale doc is not minor if it is the public one.** `dataSets/SOURCES.md` was logged as
"stale, minor" and then produced a wrong external assessment of the whole project (D-078).

---

## 7. Irreversible steps

Deploys to `main`, database writes, and anything published are one-way. Treat them differently.

- **Production deploy.** `main` deploys in about 11 seconds with no gate. Promotion is the owner's
  call, every time. Re-run `node scripts/deploy.mjs` first and commit the manifest if its content
  changed (ignore CRLF-only churn).
- **Database.** New tables need explicit `REVOKE` for `anon` and `authenticated`; RLS alone leaves
  default grants. Write RPCs follow the grant, push, revoke ritual.
- **Edge functions.** There is no Supabase CLI on this machine. Deploy through the Supabase MCP
  `deploy_edge_function` tool, preserving `verify_jwt` (chat-agent is `false` by design), then prove
  it functionally with a live request rather than trusting the round trip.
- **Publishing.** See below. Deleting later does not un-publish.

For anything irreversible, audit first and default to excluding. An audit that runs several
independent checks, each trying to refute the others' "safe" verdict, is cheap next to a mistake that
cannot be withdrawn.

---

## 8. The public mirror

The private GitLab repo (`origin`) is the deploy source and keeps full history. The public GitHub repo
`vegavault-io/vegavault` is a pruned snapshot with its own public-only history (D-070). It does not
auto-update, and it drifts: it is easy to leave it weeks behind `main` without noticing.

Before pushing, compute the delta and classify every bucket in it:

```bash
git ls-tree -r --name-only main | sort > /tmp/main.txt
(cd <public-clone> && git ls-files | sort) > /tmp/pub.txt
comm -23 /tmp/main.txt /tmp/pub.txt          # what a sync would newly publish
```

The exclusion list is [COMPLIANCE.md](../COMPLIANCE.md) section 6. **It is a list of paths that existed
when it was written.** Paths added since are not covered by it, and "not on the list" is not evidence
that something is safe to publish. Classify every new bucket on its own terms before it goes out, and
add what you learn back to section 6.

---

## 9. Leave the trail

The next session starts from what you wrote down, and it cannot see your terminal.

- [CHANGELOG.md](CHANGELOG.md): what changed, what the next session must know. Move finished items out
  of `## Open`; add discovered ones in.
- [DECISIONS.md](DECISIONS.md): an ADR for any judgement call someone might later undo. Record what was
  tried and did not work, not just the answer. The second Case-chip fix was only possible because the
  first one's reasoning was in a comment.
- Comment the why, never the what. A comment that explains a measurement, a frame, or a rejected
  alternative is worth more than the code it sits above.
