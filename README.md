# nextjs-plus

`nextjs-plus` provides type-safe helpers for the Next.js App Router.
Define your URL filters once with Zod, then reuse them in pages, links, API endpoints, and client controls.

## TL;DR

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

3. **[Client URL state](#3-client-url-state)**

   Update filters in the URL and show changes while the server loads the results.

   ```ts
   const { set } = useSearchParamsState(filters);
   const showDone = () => set({ status: "done" }, { history: "push" });
   ```

The prototype uses Next.js 16, React 19, and Zod 4.
Next.js 16.0.11 is unsupported because it can fail on [paths containing a percent sign](#22-path-parameters).
You can [run the todo app locally](#development) to try the examples.

## 1. Search params

### 1.1 Search definitions

Use `defineSearchParams` to describe the filters in your URL.
Each key names a query parameter. The [`sp` helper](#15-field-reference)
reads and writes the value. Zod checks whether the value is valid.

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

Pass the query to `filters.parse`. You get a number for `page` and an array
for the repeated `labels` key.

```ts
import { filters } from "./filters";

const query = new URLSearchParams("status=open&page=2&labels=home&labels=work");
filters.parse(query);
// { status: "open", page: 2, labels: ["home", "work"] }
```

`sp.string` reads the first `status` value. `sp.list` reads every `labels` value.
In both cases, `z.enum` checks each string against the allowed choices.
`sp.number` converts `"2"` to a number before Zod checks for a positive integer.

| API                                 | Result                                                                                                     |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `filters.parse(input, options?)`    | Returns the filter values synchronously unless you pass a promise.                                         |
| `filters.serialize(values)`         | Returns a new `URLSearchParams` with the supplied fields in definition order.                              |
| `filters.keys`                      | Contains the field names for form inputs. For example, `filters.keys.page` is `"page"`.                    |
| `filters.defaults`                  | Returns a frozen snapshot for a form reset. Here the values are `{ status: null, page: 1, labels: null }`. |
| `InferSearchParams<typeof filters>` | Describes the parsed values. A field with a default excludes `null`.                                       |
| `SearchParamsSource`                | Describes a `URLSearchParams` instance or the page's resolved `searchParams` object.                       |

### 1.2 Server Components

Pass the page's `searchParams` promise to `filters.parse` and await the result.
To build a link, pass the values you want to keep to `filters.serialize`.
Here, **Done** keeps the labels and resets the page to 1.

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

To read filters in a Client Component, pass `useSearchParams()` to `filters.parse`.
You get the values immediately. To change the filters, use [`useSearchParamsState`](#3-client-url-state).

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
[todo controls](e2e/app/app/todos/status-filter.tsx) use `key={JSON.stringify(values)}` on
`PageForm` to reset the page input and its error whenever a filter changes.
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

Use `route` to build a URL without joining strings yourself.
For example, `route("/todos/[todoId]").href({ todoId: 42 })` returns `"/todos/42"`.
TypeScript checks page paths against `PageProps` and API paths against `RouteContext`.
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

By default, `filters.parse` uses the field's default or `null` for an invalid value.
`parseSearchParams` redirects to a URL without the invalid keys.
To keep the URL and use the same defaults as `filters.parse`, pass `onInvalid: "fallback"`.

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

## 3. Client URL state

Use `useSearchParamsState` to read and update filters in a Client Component.
The controls show your changes immediately, even while the server loads the results.

Define [`filters`](#11-search-definitions) outside the component.
Pass the same object to each control so they share pending edits.
If you recreate `filters` on each render, the hook cancels unsent edits.

<!-- prettier-ignore -->
```tsx
"use client";

import { useSearchParamsState } from "nextjs-plus/search-params/client";
import { filters } from "./filters";

export function StatusFilter() {
	const { values, set, reset, isPending } = useSearchParamsState(filters, { history: "push" });

	return (
		<nav aria-label="Filter todos" aria-busy={isPending}>
			<button
				aria-pressed={values.status === "done"}
				onClick={() => set({ status: "done", page: null })}
			>
				Done
			</button>
			<button onClick={() => reset()}>Reset filters</button>
		</nav>
	);
}
```

At `/todos?page=3&labels=home`, select **Done**.
The URL changes to `/todos?status=done&labels=home`.
Clearing `page` restores its default of 1. **Reset filters** removes all
the filters but keeps unrelated parameters such as `utm=x` and the fragment `#list`.

### 3.1 Updates and history

`set` changes only the fields you pass. Use `null` to clear a field.
The [same validation rules](#14-defaults-and-validation-errors) apply to `set`
and `serialize`. Invalid values throw before the hook changes pending values
or browser history.

To avoid duplicate requests, the hook compares the new query with the request
in progress. If no request is in progress, it compares the query with the current URL.

Pass options to the hook to set defaults for that control. Each call to
`set` or `reset` can override them.

| Option        | Default                                                | Other choice                                                                   |
| ------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------ |
| `navigation`  | `"server"` requests updated server results.            | `"shallow"` uses native browser history. The server results stay as they were. |
| `history`     | `"replace"` edits the current entry.                   | `"push"` adds an entry so Back restores the previous filters.                  |
| `unknownKeys` | `"keep"` preserves unrelated keys and repeated values. | `"drop"` removes all undeclared keys.                                          |

Use shallow navigation for settings that only affect the client.
The [todo controls](e2e/app/app/todos/status-filter.tsx) use it to hide
the search box in compact view.

If a server request is in progress, the hook waits for the response before
applying a shallow change to the resulting URL. This also applies when the
controls use different definitions. For example, click **Done** and then
**Compact view**. The app shows completed todos in compact view.
Leaving the page discards the queued display change.

By default, shallow replacement clears app data in `history.state`.
Use `selectHistoryState` to keep specific fields. Return a new object with
only the fields your app owns, or return `null`. Copying the entire state
can include private Next.js fields that prevent the router from updating.
The hook skips the callback for pushes and server requests.

<!-- prettier-ignore -->
```ts
const display = useSearchParamsState(view, {
	navigation: "shallow",
	selectHistoryState(state) {
		return state && typeof state === "object" && "selection" in state
			? { selection: state.selection }
			: null;
	},
});
```

### 3.2 Debounced search

Pass `debounceMs` to `set` to delay a server request. Add `q: sp.string()`
to the [filter definition](#11-search-definitions), as in the
[todo app](e2e/app/app/todos/filters.ts).
The input displays each edit immediately. The server receives the query
after 300 ms without another edit.

<!-- prettier-ignore -->
```tsx
function Search() {
	const { values, set } = useSearchParamsState(filters);

	return (
		<form onSubmit={(event) => {
			event.preventDefault();
			set({ q: values.q });
		}}>
			<input
				aria-label="Search todos"
				value={values.q ?? ""}
				onChange={(event) => set({ q: event.target.value, page: null }, { debounceMs: 300 })}
			/>
			<button>Search</button>
		</form>
	);
}
```

Press **Enter** to send the pending search immediately.
The form calls `set` without `debounceMs`. If the search has already run,
the hook skips the request.

An immediate server update includes all pending edits for the same
definition and uses the submitting control's history option. The
[labels form](e2e/app/app/todos/status-filter.tsx) uses `history: "push"`.
If you apply labels while typing, the form submits both edits in one
request. **Back** restores the previous URL even if only the search text changed.

`isPending` covers the delay and the server request.
Each definition has one timer. Each debounced edit restarts that timer
with its own delay. When an input unmounts, the hook removes only the
unsent fields that input last edited. Other inputs keep their deadline.

A shallow change updates the display without submitting the text early.
If the search box stays mounted, the search runs at the original deadline.

### 3.3 Links that ask for confirmation

**Back**, **Forward**, and ordinary links cancel pending edits automatically.
If a React click handler or `onNavigate` can prevent a local navigation,
add `data-search-params="manual"` to the link. Call `cancelPending()`
only when the user agrees to leave. Canceling the dialog keeps the text
and its timer.

<!-- prettier-ignore -->
```tsx
import Link from "next/link";

function LeaveLink() {
	const { cancelPending } = useSearchParamsState(filters);
	return (
		<Link
			href="/todos"
			data-search-params="manual"
			onNavigate={(event) => {
				if (window.confirm("Leave this page?")) cancelPending();
				else event.preventDefault();
			}}
		>
			Leave
		</Link>
	);
}
```

`cancelPending()` clears pending edits for all controls on the page.
The controls show the values from the URL again. The hook cannot cancel
a request it already sent to the server.

## Development

The [todo app](e2e/app/app/todos) uses a packed copy of the library.
With Node.js 26 and npm, run these commands from the repository root.

```sh
npm ci
npm run e2e:prepare
npm run dev -w e2e/app
```

Open the [filtered list](http://localhost:3000/todos?status=open&page=2&labels=home&labels=work).
You should see **Buy milk** on page 2. Select **Done** to see **Water the plants**
on page 1. The URL keeps both labels.

After you change the library, run `npm run e2e:prepare` again to update the packed copy.

The [contributor guide](CONTRIBUTING.md) covers tests, supported versions,
and releases.

## Roadmap

The [implementation plan](IMPLEMENTATION.md) tracks progress. The
[feature brief](features-nextjs-plus.md) describes the proposed APIs.

| Planned API                                                                                                 | Purpose                                                                    |
| ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| [Cache tags](features-nextjs-plus.md#cache-tags) and [gated queries](features-nextjs-plus.md#gated-queries) | Invalidate related data and check access on every read.                    |
| [Server Actions](features-nextjs-plus.md#actions-and-forms)                                                 | Handle typed results and errors consistently across forms and buttons.     |
| [Forms](features-nextjs-plus.md#submission) and [form data](features-nextjs-plus.md#form-data)              | Share validation with the server and keep edits after a failed submission. |
| [Pagination](features-nextjs-plus.md#pagination)                                                            | Calculate offsets and handle pages that disappear after a deletion.        |
| [Drizzle and Postgres](features-nextjs-plus.md#database-errors)                                             | Map constraint violations to field errors.                                 |
| [ESLint plugin](features-nextjs-plus.md#later)                                                              | Flag missing cache tags and accidental exports of unguarded queries.       |

## Design principles

The project uses these criteria for public APIs.

- Public APIs should be simple and easy to understand at the call site. Check the [E2E app](e2e/app/app) for unnecessary setup or code that manages library internals.
- Each helper solves a recurring App Router or React problem. General utilities stay internal.
- Helpers work independently and import only the dependencies they need.
- TypeScript infers types from application code. Filters, forms, and Server Actions can share Zod fields.
- Callers can override defaults, such as how a parser handles invalid input.
- Application code uses Next.js and React APIs such as `searchParams`, `useActionState`, and `"use cache"` directly.
- Unit tests cover isolated logic. Type tests check inference and invalid calls. Playwright tests exercise the packaged library in a running Next.js app.
