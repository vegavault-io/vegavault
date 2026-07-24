# Contributing to VegaVault

VegaVault is a free, non-commercial, open-source atlas of declassified UAP records. Every record cites
its source.

## Ground rules

- Coordinates come from the source or a gazetteer, never guessed. Unlocated records are card-only.
- Every record links to its source, and the link resolves.
- `gislink` ids are append-only; do not renumber or drop existing records.
- Data rights follow [COMPLIANCE.md](COMPLIANCE.md). Restricted datasets and secrets stay out of this
  repository.

## How to contribute

1. Open an issue describing the change or the source you want to add.
2. For a new data source, read [dataSets/SOURCES.md](dataSets/SOURCES.md) (the inclusion gate) and
   [COMPLIANCE.md](COMPLIANCE.md) first.
3. Fork, branch, and open a pull request. Keep changes focused; explain the reason.
4. Verify by running: there is no unit suite; drive the app and check the DOM. See
   [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md) for conventions and the definition of done.
5. Follow [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).

## Licence

Code is MIT ([LICENSE](LICENSE)). Data keeps each source's own terms ([COMPLIANCE.md](COMPLIANCE.md));
rights-constrained datasets are not included in this repository.

## Support

Optional contributions via [Open Collective](https://opencollective.com/vegavault), fiscally hosted by
the Open Source Collective (501(c)(6)). Contributions cover hosting and API costs and are not
tax-deductible.
