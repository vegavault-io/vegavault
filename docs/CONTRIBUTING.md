# Contributing

For humans and for AI agents. Both follow the same rules.

---

## Before you change anything

1. Read [ARCHITECTURE.md](ARCHITECTURE.md); the two-frame model and `gislink` are required context.
2. Skim [DECISIONS.md](DECISIONS.md). Several odd-looking things are deliberate. If your change
   reverses an ADR, say so explicitly and update it.
3. Check [CHANGELOG.md](CHANGELOG.md#open); someone may already be on it.

---

## Invariants

A change that breaks one is wrong even if it works.

| # | Invariant | Reference |
|---|---|---|
| 1 | Coordinates come from the source or a gazetteer, never guessed; unlocated records are card-only | D-002, D-003 |
| 2 | Every record cites its source, and the link resolves | D-025 |
| 3 | `gislink` is append-only; builds print `newMints`, expect 0 | D-008 |
| 4 | Source rights, notices, and repository exclusions follow [COMPLIANCE.md](../COMPLIANCE.md) | D-030, D-032 |
| 5 | One card layout for all record sources; institutions (business listings) are the sole exception | D-007, D-024 |
| 6 | Files and DB agree: change a build script, push to Supabase | D-005 |

---

## Conventions

### Comments
Comment the why, never the what.

```js
// GOOD, states a constraint the code cannot show:
// The alias table is consulted BEFORE the coordinate test because tokens like
// CENTCOM DO carry a crude region centroid; take the coordinate branch first and
// the card renders a bare "CENTCOM" on a point that implies precision we never had.

// BAD:
// check the alias table, then check coordinates
```

### Commit messages
- Describe the change and its consequence. Wrap at ~72.
- No Claude/Anthropic attribution: no co-author lines, no "generated with" footers.

### Style
- Vanilla JS, no bundler, no framework. Match the file you are in.
- Colors follow VV-ICD-001: amber `#FFB000` is the sole hero hue; domain colors (air/sea/space/lunar)
  are reserved for the map.
- Fonts: Michroma (wordmark), Chakra Petch (UI), Public Sans (prose), IBM Plex Mono (data/labels).

---

## Definition of done

- [ ] Verified by running, not by reading: headless check or screenshot.
- [ ] Data changes pushed to Supabase; card, pin, and chat agree.
- [ ] `newMints: 0`, unless records were intentionally added (say so).
- [ ] Wiki rebuilt if `wiki-folder/` changed, and the built file confirmed to contain the change
      (the build can fail silently; RUNBOOK §2).
- [ ] No console errors on load.
- [ ] [CHANGELOG.md](CHANGELOG.md) updated.
- [ ] ADR added to [DECISIONS.md](DECISIONS.md) for any judgement call someone might later undo.

---

## Verifying your work

There is no test suite. Drive the real app headlessly:

```js
// scratchpad/verify-<thing>.cjs
const { chromium } = require('<…>/playwright-core');
const b = await chromium.launch({ channel: 'msedge', headless: true });
const p = await b.newPage();
p.on('pageerror', e => errors.push(e.message));           // ALWAYS collect errors
await p.goto('http://127.0.0.1:8092');
await p.waitForFunction(() => window.viewer && window.viewer.dataSources.length > 0);
await p.evaluate(() => window.flyToGislink('GEI-0236')); // exercise the real path
// assert on the DOM the user would actually see
```

Worth asserting, learned from real bugs:
- a card from each source renders the same field set;
- offworld records have no coordinates and read "Earth orbit" / "Lunar";
- no aliased token (`CENTCOM`) leaks as a bare string;
- `newMints` is 0;
- zero page errors.

---

## For AI agents working in this repo

- Read [DECISIONS.md](DECISIONS.md) before changing anything that looks wrong.
- Verify by running. Every claim in your summary should be backed by output you saw.
- Report accurately. A known gap written down is worth more than a silent one.
- Update [CHANGELOG.md](CHANGELOG.md) and add ADRs. The next session starts from what you wrote down.
- `.claude/` carries the project hooks. Do not remove them.

---

## Onboarding

```bash
git clone https://github.com/vegavault-io/vegavault.git
cd vegavault/git && python -m http.server 8080     # the app runs with no build step
```

Two things are not in the repo and must be obtained separately:

- Upstream source clones (`dataSets/sources/pursue-ufo-files/`, `uap-disclosure-archive/`): clone them
  to re-run a builder.
- Secrets: the Supabase service key and `ANTHROPIC_API_KEY` ([RUNBOOK.md](RUNBOOK.md#4-secrets--keys)).
  Nothing secret is in the repo; the client-side anon key is public by design.
