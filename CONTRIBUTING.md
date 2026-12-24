# Developing nextjs-plus

Start with the [design principles](README.md#design-principles) and the
[roadmap](README.md#roadmap). Keep a realistic call site, a type
test and a behavioral test alongside each public API. When fixing a bug, add
a regression test at the simplest level that reproduces it.

When you edit the README, follow the [required README structure](AGENTS.md#readme-structure).

## Local setup

Use Node.js 26 and npm from the repository root. The root package is the
library. The [todo app](examples/todo-app) is a private workspace that shares
the root lockfile. Listing `.` in the workspace list lets Changesets discover
the library.

```sh
npm ci
npx playwright install --only-shell chromium firefox webkit
npm run check
npm run test:e2e:all
```

On Linux add `--with-deps` to the Playwright install command if browser system
dependencies are missing. The packaging step uses the system `tar` command.

| Command                | What it does                                                    |
| ---------------------- | --------------------------------------------------------------- |
| `npm run build`        | Emit ESM, source maps and declarations with tsdown              |
| `npm run dev`          | Watch library sources and rebuild the package                   |
| `npm test`             | Build, type-check the library and todo app, then run Vitest     |
| `npm run check`        | Run formatting, tests, ESLint, publint and Are the Types Wrong? |
| `npm run format`       | Format project files with Prettier                              |
| `npm run test:e2e`     | Build the package and production app, then run Chromium         |
| `npm run test:e2e:all` | Run the same journey in Chromium, Firefox and WebKit            |

The package is ESM-only. Export shared helpers from `src/index.ts`, server helpers
from `src/server.ts`, and client helpers from `src/client.ts`. Both the server
and client re-export the shared helpers. Within the library, import directly
from the implementation files.

Put `"use client"` in the file that defines a client helper, not in `src/client.ts`.
A directive there would stop the shared helpers from working in Server Components.
The build keeps one JavaScript file per module so the directives survive. The setup
script lists the files that need one.

Run `npm run typegen` to refresh the todo app's route types. The declaration tests
use bundler resolution and check the generated routes with `skipLibCheck: false`.
A second run checks NodeNext resolution, and another checks an app without generated types.
The app tests also load Next.js's generated link types to check `Link` and `router.push`.

`npm run typecheck` and `npm run lint` first build the library and replace the todo app's
packed copy, so they always check your latest changes.

## Browser tests

The app uses Next.js 16 with Cache Components, typed routes, React 19 and
Zod 4. Each run builds the library, runs `npm pack` and extracts the tarball
into the app's local `node_modules`. The setup script checks the resolved
paths, the three public exports, the client directives, and the server guard.
It also verifies that deep imports fail. The app builds against the shipped files. Playwright
starts and stops the production server on `127.0.0.1:3210`.

The app is also the example that library users read. Put pages, endpoints and
hooks that only the tests need in the `app/(e2e)` route group, and route type
tests in `tests/types/app`. Keep the rest of the app realistic.

For interactive work run `npm run e2e:prepare` and then
`npm run dev -w examples/todo-app`. Open [the todo list](http://localhost:3000/todos).
Refresh the packed copy after changing library code. The app intentionally
doesn't follow the library's watch output.

CI tests Chromium on pull requests. Main and manual runs also test Firefox
and WebKit with the locked versions. The compatibility jobs install peer
versions in the app workspace for that run only. The checks job also runs
the library's type and unit tests with Zod 4.4.0 installed at the root.

| Node.js | Next.js, React and Zod                     | Browsers                                                  |
| ------- | ------------------------------------------ | --------------------------------------------------------- |
| 26      | Locked versions                            | Chromium, plus Firefox and WebKit on main and manual runs |
| 24      | Latest 16.x, 19.x and 4.x                  | Chromium                                                  |
| 22      | Latest patches of 16.4.x, 19.0.x and 4.4.x | Chromium                                                  |

The Node.js 22 job uses Next.js 16.4.x so it can run the full browser suite.
Earlier releases can fail on [a percent sign in a page ID](README.md#22-path-parameters).
The package still accepts earlier 16.x releases except 16.0.11.

Playwright retains traces on failure. Download the CI artifact and run
`npx playwright show-trace path/to/trace.zip` to inspect one.

## Releases

1. Add a user-facing note with `npm run changeset` alongside a feature or fix.
2. Run `npm run version-packages` on a release branch. Review the changelog,
   version and lockfile in a pull request.
3. Before the first release configure [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/)
   for package `nextjs-plus`, repository `bennettdams/nextjs-plus`, workflow
   `ci.yml` and GitHub environment `npm-publish`. Restrict that environment to main
   and configure a required reviewer for release approval.
4. After the release PR merges, run the **CI** workflow manually on `main`
   with the exact version from `package.json`. Leaving it blank runs tests only.
   After the checks and environment approval, the publish job verifies the
   requested filename and publishes the tarball tested by all three browsers.
   The job uses OIDC and needs no stored npm token.
