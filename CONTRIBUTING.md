# Contributing to VegaVault

Thanks for your interest. VegaVault is a **free, non-commercial, open-source** atlas of declassified UAP records — the product is *provenance, not spectacle*. Every record cites where it came from.

## Ground rules (from `CLAUDE.md`)

- **Never invent a coordinate.** No confident location → no pin, and the card says why. A dot on a map is a factual claim.
- **Every record cites its source, and the link resolves.**
- **Respect data rights.** Public-domain sources may carry full text; rights-constrained sources (e.g. GEIPAN) are **facts + our own gloss + a deep link only** — never verbatim, never re-hosted. See `COMPLIANCE.md`.
- **`gislink` IDs are append-only.** Don't renumber or silently drop existing records — deep links depend on them.
- **Never commit secrets or bulk media / raw archives.** Restricted datasets stay out of this repository.

## How to contribute

1. Open an issue describing the change or the source you want to add.
2. For a new data source, read `dataSets/SOURCES.md` (the inclusion gate) and `COMPLIANCE.md` first.
3. Fork, branch, and open a pull request. Keep changes focused; explain the "why."
4. Verify by running — there's no unit suite; drive the app and check the DOM a user would see.
5. Be excellent to each other — see `CODE_OF_CONDUCT.md`.

## What this repo is / isn't

- **Code** (this repo) is **MIT-licensed** — see `LICENSE`.
- **Data** is not ours to relicense; each source keeps its own terms (`COMPLIANCE.md`). Rights-constrained datasets are **not** included here.

## Support

VegaVault runs on optional contributions via [Open Collective](https://opencollective.com/vegavault) (fiscally hosted by the Open Source Collective, a 501(c)(6) nonprofit). Contributions cover hosting/API costs and are **not tax-deductible**.
