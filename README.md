# nextjs-plus

1. **[Search params](#1-search-params)**

   Read and validate URL filters with Zod.

   ```ts
   const filters = defineSearchParams({ status: sp.string(z.enum(["open", "done"])) });
   const values = filters.parse(new URLSearchParams("status=open"));
   ```

2. **[Typed routes](#2-typed-routes)**

   Build type-safe URLs for Next.js pages and API endpoints.

   ```ts
   const todo = route("/todos/[todoId]", { search: filters });
   todo.href({ todoId: 42 }, values); // "/todos/42?status=open"
   ```

The prototype targets Next.js 16, React 19, and Zod 4. **Next.js 16.0.11 is
unsupported** because it can fail on [paths containing a percent sign](#22-path-parameters).

## 1. Search params

### 1.1 Search definitions

`defineSearchParams` maps each query key to an [`sp` field](#15-field-reference).
The `sp` helper determines how to read and write the URL value.
Your Zod schema determines which values the field accepts.

<!-- prettier-ignore -->
```ts
// app/todos/filters.ts
import { defineSearchParams, sp, type InferSearchParams } from "nextjs-plus/search-params";
import { z } from "zod";

export const filters = defineSearchParams({
	status: sp.string(z.enum(["open", "done"])),
	page: sp.number(z.number().int().positive()).default(1),
	labels: sp.list(z.enum(["home", "work"])),
});

export type Filters = InferSearchParams<typeof filters>;
```

`sp.string` reads the first `status` value. `sp.list` reads every `labels` value.
In both cases, `z.enum` checks each string against the allowed choices.
`sp.number` converts `"2"` to a number before Zod checks for a positive integer.

```ts
import { filters } from "./filters";

const query = new URLSearchParams("status=open&page=2&labels=home&labels=work");
filters.parse(query);
// { status: "open", page: 2, labels: ["home", "work"] }
```

| API                                 | Result                                                                                                     |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `filters.parse(input, options?)`    | Returns the filter values synchronously unless you pass a promise.                                         |
| `filters.serialize(values)`         | Returns a new `URLSearchParams` with the supplied fields in definition order.                              |
| `filters.keys`                      | Contains the field names for form inputs. For example, `filters.keys.page` is `"page"`.                    |
| `filters.defaults`                  | Returns a frozen snapshot for a form reset. Here the values are `{ status: null, page: 1, labels: null }`. |
| `InferSearchParams<typeof filters>` | Describes the parsed values. A field with a default excludes `null`.                                       |
| `SearchParamsSource`                | Describes a `URLSearchParams` instance or the page's resolved `searchParams` object.                       |

### 1.2 Server Components

A page's `searchParams` prop is a promise. `DoneLink` awaits the parsed
filters, keeps the labels, and resets the page to its default.

<!-- prettier-ignore -->
```tsx
// app/todos/page.tsx
import Link from "next/link";
import { Suspense } from "react";
import { filters } from "./filters";

async function DoneLink({ searchParams }: PageProps<"/todos">) {
	const values = await filters.parse(searchParams);
	const query = filters.serialize({ ...values, status: "done", page: 1 });
	return <Link href={`/todos?${query}`}>Done</Link>;
}

export default function Page(props: PageProps<"/todos">) {
	return (
		<Suspense fallback={<p>Loading filters...</p>}>
			<DoneLink {...props} />
		</Suspense>
	);
}
```

For the [example query](#11-search-definitions), **Done** links to `/todos?status=done&labels=home&labels=work`.
`serialize` omits `page=1` because `1` is the default. It also omits undeclared
keys such as `utm_source`. Your code supplies the path unless you use
[typed routes](#2-typed-routes).

### 1.3 Client Components

`useSearchParams()` returns the current query, so `parse` returns the values
synchronously.

<!-- prettier-ignore -->
```tsx
// app/todos/active-labels.tsx
"use client";

import { useSearchParams } from "next/navigation";
import { filters } from "./filters";

export function ActiveLabels() {
	const { labels } = filters.parse(useSearchParams());
	return <p>Labels: {labels?.join(", ") ?? "All"}</p>;
}
```

An uncontrolled input reads `defaultValue` when it mounts. The
[todo list](e2e/app/app/todos/page.tsx) uses `key={JSON.stringify(values)}` on
`StatusFilter` to reset the page input and its error whenever a filter changes.
A key based on `page` alone would keep a rejected edit if only `status` changed.

### 1.4 Defaults and validation errors

`.default(value)` validates the default when you define the field.
Missing and empty fields always use the default or `null`. For invalid
values, `parse` uses the same fallback unless you set `onInvalid: "throw"`.

| Call                                                   | Result                                               |
| ------------------------------------------------------ | ---------------------------------------------------- |
| `filters.parse({ status: "open", page: "0" })`         | Returns `{ status: "open", page: 1, labels: null }`. |
| `filters.parse({ page: "0" }, { onInvalid: "throw" })` | Throws a `ZodError` with an issue at `["page"]`.     |
| `filters.serialize({ page: 0 })`                       | Throws a `ZodError` at `["page"]` before navigation. |
| `filters.serialize({ page: null })`                    | Omits `page`. The next read returns `1`.             |

With `onInvalid: "throw"`, `parse` reports all invalid fields in one `ZodError`.
For a promise input, the returned promise rejects with that error.

`serialize` treats `null`, `""`, and `[]` as requests to clear a field before
it checks the field type. In JavaScript, even `{ page: [] }` clears the page.
TypeScript rejects that call. An explicit `undefined` or a list with an empty
item such as `[""]` causes a `ZodError`.

### 1.5 Field reference

| Helper                | Query format                                                                            |
| --------------------- | --------------------------------------------------------------------------------------- |
| `sp.string()`         | Preserves spaces, including trailing spaces.                                            |
| `sp.number()`         | Accepts finite decimals such as `-1.5`. Rejects whitespace, leading `+`, and exponents. |
| `sp.boolean()`        | Accepts only `true` and `false`.                                                        |
| `sp.date()`           | Reads ISO timestamps with a time zone and writes UTC.                                   |
| `sp.list(z.string())` | Reads repeated keys in order and keeps duplicates. Commas are literal text.             |

#### Repeated keys

A scalar field uses the first value, even if the value is empty.
A single `labels=` uses the fallback. In `labels=home&labels=`, the empty
item invalidates the whole list. With `onInvalid: "throw"`, the issue path
is `["labels", 1]`.

#### Text and numbers

`sp.string().default("")` supports an empty search box. A custom schema such
as `sp.string(z.string())` rejects an empty default. Empty enum choices read as missing.

Field names and text require well-formed Unicode. The computed property
`["__proto__"]` defines a literal key named `__proto__` in an object.

`sp.number()` converts text to a JavaScript number before validation.
A string field preserves leading zeros in IDs and exact decimal digits.

#### Dates

Timestamps require `Z` or a numeric offset. Seconds are optional.
Both `2026-03-01T10:00Z` and `2026-03-01T10:00:00Z` serialize as
`2026-03-01T10:00:00.000Z`. In a URL, `%2B` represents the `+` in `+01:00`.
`URLSearchParams.set()` takes the literal `+`.

### 1.6 Shared Zod schemas

A filter can reuse a field from a Server Action schema. For example,
`sp.string(updateTodoSchema.shape.status)` accepts the same status values
as the action.

```ts
import { sp } from "nextjs-plus/search-params";
import { z } from "zod";

const updateTodoSchema = z.object({ status: z.enum(["open", "done"]) });
const status = sp.string(updateTodoSchema.shape.status);
```

Scalar helpers accept an optional synchronous Zod schema for the decoded value.
`sp.list` requires a synchronous schema for each string item.
Supported schemas include strings, enums, literals, numbers, booleans, and dates.
TypeScript preserves brands and literal types. For example, the `z.enum` schema
above gives `status` the choices `"open" | "done"`.

TypeScript rejects `z.union`, pipes, and `.transform()` in field definitions.
In JavaScript, those definitions throw a `TypeError`. Async refinements
throw a `TypeError` when validation runs.

#### Normalization order

The same schema validates defaults, reads, and writes. The schema must
accept its own output unchanged. Here Zod trims the text before it checks
the length of each field or list item.

<!-- prettier-ignore -->
```ts
import { defineSearchParams, sp } from "nextjs-plus/search-params";
import { z } from "zod";

const term = z.string().trim().toLowerCase().min(2);
const search = defineSearchParams({
	q: sp.string(term).default("all"),
	tags: sp.list(term),
});

const query = search.serialize({ q: " Milk ", tags: [" Home "] });
query.toString(); // "q=milk&tags=home"
search.parse(query); // { q: "milk", tags: ["home"] }
```

Each validator runs once per value. With `z.string().min(2).trim()`, the spaces
in `" a "` count toward the minimum. The resulting `q=a` fails on the next read.
Custom overwrites can also change the value on each read.

<details>
<summary>Changes since the initial prototype</summary>

| Initial prototype   | Current API                                         |
| ------------------- | --------------------------------------------------- |
| `.empty`            | `.defaults`                                         |
| `onInvalid: "null"` | `onInvalid: "fallback"`                             |
| `labels=home,work`  | `labels=home&labels=work`                           |
| Asynchronous reads  | Only promise inputs require `await` with `parse`.   |
| Unchecked writes    | `serialize` throws a `ZodError` for invalid values. |

</details>

## 2. Typed routes

`route` checks page templates against `PageProps` and API endpoint templates
against `RouteContext`. For example,
`route("/todos/[todoId]").href({ todoId: 42 })` returns `"/todos/42"`.
Without a search definition, the route exposes only `href`.

The [todo app's Next.js config](e2e/app/next.config.ts) sets `typedRoutes: true`.
`next typegen`, `next dev`, and `next build` generate the route types.
After you regenerate the types, TypeScript flags deleted pages, deleted
endpoints, and renamed path parameters.

### 2.1 Links that keep filters

The list, detail page, and [API endpoint](#24-api-endpoints) share the same
[search definition](#11-search-definitions).
`href` calls `filters.serialize` with the values you supply. You can pass
the result directly to `<Link>` or `router.push`.

<!-- prettier-ignore -->
```ts
// app/todos/routes.ts
import { route } from "nextjs-plus/routes";
import { filters } from "./filters";

export const routes = {
	todos: route("/todos", { search: filters }),
	todo: route("/todos/[todoId]", { search: filters }),
	todoApi: route("/api/todos/[todoId]", { search: filters }),
};

routes.todos.href({ status: "open", page: 1 });
// "/todos?status=open"

routes.todo.href({ todoId: "Buy milk" }, { labels: ["home", "work"] });
// "/todos/Buy%20milk?labels=home&labels=work"
```

Each link starts with a new query. The [list page](e2e/app/app/todos/page.tsx)
passes its filters to the detail link. The [detail page](e2e/app/app/todos/%5BtodoId%5D/page.tsx)
reads those filters from the URL, so **Back to todos** keeps them even after a reload.

<!-- prettier-ignore -->
```tsx
import Link from "next/link";
import { routes } from "./routes";

async function TodoLink(props: PageProps<"/todos">) {
	const values = await routes.todos.parseSearchParams(props, { onInvalid: "fallback" });
	return <Link href={routes.todo.href({ todoId: "Buy milk" }, values)}>Buy milk</Link>;
}

async function BackLink(props: PageProps<"/todos/[todoId]">) {
	const values = await routes.todo.parseSearchParams(props);
	return <Link href={routes.todos.href(values)}>Back to todos</Link>;
}
```

### 2.2 Path parameters

| Route template          | Example call                              | Path                |
| ----------------------- | ----------------------------------------- | ------------------- |
| `/todos`                | `todos.href()`                            | `/todos`            |
| `/todos/[todoId]`       | `todo.href({ todoId: 42 })`               | `/todos/42`         |
| `/api/todos/[todoId]`   | `todoApi.href({ todoId: 42 })`            | `/api/todos/42`     |
| `/files/[...path]`      | `files.href({ path: ["home", "notes"] })` | `/files/home/notes` |
| `/archive/[[...parts]]` | `archive.href()`                          | `/archive`          |
| `/archive/[[...parts]]` | `archive.href({ parts: [2026, 12] })`     | `/archive/2026/12`  |

`href` encodes each raw string or number once. For example, `"a/b"` becomes
`a%2Fb`. Empty strings, `.`, and `..` cause a `TypeError`.

A catch-all parameter takes a nonempty array. For an optional catch-all with
only search values, the first argument is an empty object, as in
`archive.href({}, { page: 2 })`.

For paths outside both generated lists, `route("/legacy/[id]", { typedRoutes: false })`
skips the path check. TypeScript still checks the parameters in the template.
The package declarations still require the generated `PageProps` type.

**IDs containing `%`.** For the ID `100%`, `href` correctly builds
`/todos/100%25`. Some Next.js releases return HTTP 500 before the page runs,
so the library cannot correct the URL. We reproduced this on 16.0.10,
16.0.11, 16.1.7, 16.2.12, and 16.3.8. Only 16.0.11 is excluded from the
peer dependency. If your page IDs can contain `%`, use a version that passes
the [browser test](e2e/tests/routes.spec.ts), such as 16.4.6 or 16.5.2.

### 2.3 Correct an invalid URL

Pass the arguments Next.js gives you directly to `parseSearchParams`.
The route calls `filters.parse` and returns a promise for the same filter values.
If a filter is invalid, the route redirects by default.

| Where you call it | Call                                                           | Query source                   |
| ----------------- | -------------------------------------------------------------- | ------------------------------ |
| Page              | `routes.todo.parseSearchParams(props, options?)`               | `props.searchParams`           |
| Route Handler     | `routes.todoApi.parseSearchParams(request, context, options?)` | `request.nextUrl.searchParams` |

For dynamic paths, the route reads `props.params` or `context.params` to
rebuild the path. Pass the original parameters without decoding them.

| `onInvalid`  | Behavior for `/todos/Buy%20milk?page=0&status=open`                    |
| ------------ | ---------------------------------------------------------------------- |
| `"redirect"` | Redirects to `/todos/Buy%20milk?status=open` by default.               |
| `"fallback"` | Keeps the URL and returns `{ status: "open", page: 1, labels: null }`. |
| `"throw"`    | Rejects with a `ZodError` at `["page"]`.                               |

A redirect removes every occurrence of an invalid key. One invalid list
item removes the whole list. Blank fields, explicit defaults, and unrelated
keys such as `utm=x&utm=y` stay in the URL. Next.js may group entries by key
but preserves the order of each key's values.

#### Redirect limitations

- A custom refinement that throws its own `ZodError` can cause a redirect
  to remove an unrelated key. Return `false` for a failed `.refine()` check.
- Redirects require Next.js. Native Node.js ESM cannot resolve the
  `next/navigation` import when the route redirects.

### 2.4 API endpoints

The [todo endpoint](e2e/app/app/api/todos/%5BtodoId%5D/route.ts) uses the
same filters as the detail page. Pass the `NextRequest` and `RouteContext`
to the route you declared in [section 2.1](#21-links-that-keep-filters).

<!-- prettier-ignore -->
```ts
// app/api/todos/[todoId]/route.ts
import type { NextRequest } from "next/server";
import { routes } from "../../../todos/routes";

export async function GET(request: NextRequest, context: RouteContext<"/api/todos/[todoId]">) {
	const filters = await routes.todoApi.parseSearchParams(request, context);
	const { todoId } = await context.params;
	return Response.json({ todoId, filters });
}
```

For `/api/todos/100%25?page=0&status=open`, the endpoint returns a 307
redirect to `/api/todos/100%25?status=open`. The ID stays `100%`.
Use the same call for [static endpoints](e2e/app/app/api/todos/route.ts).

To return the default page without a redirect, pass the options last.

```ts
const filters = await routes.todoApi.parseSearchParams(request, context, { onInvalid: "fallback" });
```

## Development

The [todo app](e2e/app/app/todos) uses a packed copy of the library.
The following commands start the app from the repository root with Node.js 26 and npm.

```sh
npm ci
npm run e2e:prepare
npm run dev -w e2e/app
```

On the [filtered list](http://localhost:3000/todos?status=open&page=2&labels=home&labels=work),
**Done** resets the page to 1 and keeps both labels in the URL.
After a library change, `npm run e2e:prepare` refreshes the packed copy.

The [contributor guide](CONTRIBUTING.md) covers tests, supported versions,
and releases.

## Roadmap

The [implementation plan](IMPLEMENTATION.md) tracks progress. The
[feature brief](features-nextjs-plus.md) describes the proposed APIs.

| Planned API                                                                                                 | Purpose                                                                    |
| ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| [Client URL state](features-nextjs-plus.md#client-state)                                                    | Show filter changes before navigation finishes and debounce searches.      |
| [Cache tags](features-nextjs-plus.md#cache-tags) and [gated queries](features-nextjs-plus.md#gated-queries) | Invalidate related data and check access on every read.                    |
| [Server Actions](features-nextjs-plus.md#actions-and-forms)                                                 | Handle typed results and errors consistently across forms and buttons.     |
| [Forms](features-nextjs-plus.md#submission) and [form data](features-nextjs-plus.md#form-data)              | Share validation with the server and keep edits after a failed submission. |
| [Pagination](features-nextjs-plus.md#pagination)                                                            | Calculate offsets and handle pages that disappear after a deletion.        |
| [Drizzle and Postgres](features-nextjs-plus.md#database-errors)                                             | Map constraint violations to field errors.                                 |
| [ESLint plugin](features-nextjs-plus.md#later)                                                              | Flag missing cache tags and accidental exports of unguarded queries.       |

## Design principles

The project uses these criteria for public APIs.

- Each helper solves a recurring App Router or React problem. General utilities stay internal.
- Helpers work independently and import only the dependencies they need.
- TypeScript infers types from application code. Filters, forms, and Server Actions can share Zod fields.
- Callers can override defaults, such as how a parser handles invalid input.
- Application code uses Next.js and React APIs such as `searchParams`, `useActionState`, and `"use cache"` directly.
- Unit tests cover isolated logic. Type tests check inference and invalid calls. Playwright tests exercise the packaged library in a running Next.js app.
