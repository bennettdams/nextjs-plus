# Release notes

Run `npm run changeset` for a user-facing change, select `nextjs-plus`, and
describe its effect on consumers. Commit the generated Markdown file with the
change. The private test app is excluded from releases.

When preparing a release, run `npm run version-packages` and review the version,
changelog and lockfile together in a pull request. Publishing is a separate
manual step described in [the release guide](../CONTRIBUTING.md#releases).
