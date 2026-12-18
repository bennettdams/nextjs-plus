# nextjs-plus

Use the same Zod fields to read URL filters, build typed links, and validate forms in the Next.js App Router.
Each helper works on its own.

## TL;DR

1. **[Search params](#1-search-params)**

   Parse the todo list's page number and repeated labels on the server or client.

   ```ts
   const page = z.coerce.number().int().positive();
   const label = z.enum(["home", "work"]);
   const filters = defineSearchParams({ page: sp.number(page).default(1), labels: sp.list(label) });
   const values = filters.parse({ page: "2", labels: ["home", "work"] });
   ```

2. **[Typed routes](#2-typed-routes)**

   Build a type-safe link to a todo that keeps the current filters.

   ```ts
   const todo = route("/todos/[todoId]", { search: filters });
   todo.href({ todoId: 42 }, values); // "/todos/42?page=2&labels=home&labels=work"
   ```

3. **[Client URL state](#3-client-url-state)**

   Update the URL and show the new selection while the server loads the filtered todos.

   ```ts
   const { set } = useSearchParamsState(filters);
   const showHome = () => set({ labels: ["home"], page: null }, { history: "push" });
   ```

4. **[Form data](#4-form-data)**

   Parse localized numbers, keep repeated labels, and reject duplicate page numbers with the same Zod fields.

   ```ts
   const schema = z.object({ page: page.nullable(), labels: z.array(label).default([]) });
   const result = parseFormData(schema, formData);
   if (result.success) set(result.data);
   ```

## Requirements

The prototype requires Next.js 16 except [16.0.11](#22-path-parameters), React 19, and Zod `^4.4.0`.
[Run the todo app locally](#development) to try the helpers together.

## 1. Search params

`defineSearchParams(fields)` defines how to read and write each query parameter.

<!-- prettier-ignore -->
```ts
// app/todos/filters.ts
import { defineSearchParams, sp, type InferSearchParams } from "nextjs-plus/search-params";
import { z } from "zod";

export const page = z.coerce.number().int().positive();
export const label = z.enum(["home", "work"]);

export const filters = defineSearchParams({
	page: sp.number(page).default(1),
	labels: sp.list(label),
	q: sp.string(),
});

export type Filters = InferSearchParams<typeof filters>;
```

### 1.1 Reads and writes

```ts
const query = new URLSearchParams("page=2&labels=home&labels=work");
const values = filters.parse(query); // { page: 2, labels: ["home", "work"], q: null }
filters.serialize({ ...values, page: 1 }).toString(); // "labels=home&labels=work"
```

| API                                 | Result                                                                                   |
| ----------------------------------- | ---------------------------------------------------------------------------------------- |
| `filters.parse(input, options?)`    | Returns parsed values synchronously unless you pass a promise.                           |
| `filters.serialize(values)`         | Returns a new `URLSearchParams` in definition order. Omits defaults and undeclared keys. |
| `filters.keys`                      | Maps each field to its name. For example, `filters.keys.page` is `"page"`.               |
| `filters.defaults`                  | Returns a frozen snapshot. Here you get `{ page: 1, labels: null, q: null }`.            |
| `InferSearchParams<typeof filters>` | The parsed type. Fields with defaults exclude `null`.                                    |
| `SearchParamsSource`                | A `URLSearchParams` instance or a page's resolved `searchParams` object.                 |

In a Server Component, use `await filters.parse(props.searchParams)`.
In a Client Component, use `filters.parse(useSearchParams())` or [update the URL with the hook](#3-client-url-state).

### 1.2 Defaults and errors

`.default(value)` validates the default when you define the field.
Missing and empty values always use the default or `null`.

| Call                                                   | Result                                                                                     |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| `filters.parse({ page: "0" })`                         | Uses `page: 1`. The default `onInvalid` is `"fallback"`.                                   |
| `filters.parse({ page: "0" }, { onInvalid: "throw" })` | Throws a `ZodError` for all invalid fields. For async reads, the returned promise rejects. |
| `filters.serialize({ page: 0 })`                       | Throws a `ZodError` at `["page"]`.                                                         |
| `filters.serialize({ page: null })`                    | Omits `page`. The next read returns `1`.                                                   |

### 1.3 Field types

Scalar fields read the first value. Each accepts an optional synchronous Zod schema.
`sp.list` requires a schema for each string item.

| Field                 | URL format                                                                            |
| --------------------- | ------------------------------------------------------------------------------------- |
| `sp.string(schema?)`  | Preserves spaces and leading zeros.                                                   |
| `sp.number(schema?)`  | Accepts finite decimals such as `-1.5`. Rejects spaces, a leading `+`, and exponents. |
| `sp.boolean(schema?)` | Accepts only `true` and `false`.                                                      |
| `sp.date(schema?)`    | Reads ISO timestamps with a time zone and writes UTC.                                 |
| `sp.list(item)`       | Keeps repeated values in order, including duplicates. Commas are literal text.        |

The helpers decode URL text before Zod runs. Even with `z.coerce.number()`, `page=1e2` fails the decimal check.
Unions, pipes, transforms, and async refinements are unsupported.

<details>
<summary>Empty items, dates, and Zod validation</summary>

- A single `labels=` uses the fallback. In `labels=home&labels=`, the empty item invalidates the list at `["labels", 1]`.
- On writes, `null`, `""`, and `[]` clear a field. An explicit `undefined` or an empty list item causes a `ZodError`.
- `sp.string().default("")` allows an empty default. A custom string schema requires a nonempty default. Names and text require well-formed Unicode.
- Timestamps accept `Z` or a numeric offset. Seconds are optional. In a URL, encode the `+` in `+01:00` as `%2B`.
- Defaults, reads, and writes use the same schema. The schema must accept its own output unchanged. Use `z.string().trim().min(2)` to check the length after trimming.
- Scalar schemas support strings, numbers, booleans, dates, enums, and literals. TypeScript preserves brands and literal types.

</details>

## 2. Typed routes

With `route(path, options?)`, TypeScript checks paths against the page and Route Handler types that Next.js generates.
Without options, a route exposes only `href`. The `search` option adds query arguments and enables `parseSearchParams`.

<!-- prettier-ignore -->
```ts
// app/todos/routes.ts
import { route } from "nextjs-plus/routes";
import { filters } from "./filters";

export const todos = route("/todos", { search: filters });
export const todo = route("/todos/[todoId]", { search: filters });
export const todoApi = route("/api/todos/[todoId]", { search: filters });

todo.href({ todoId: "Buy milk" }, { page: 1, labels: ["home"] });
// "/todos/Buy%20milk?labels=home"
```

### 2.1 Links and requests

| Call                                                          | Result                                                                                                  |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `todos.href(search?)`                                         | Returns a Next.js `Route` for the list.                                                                 |
| `todo.href(params, search?)`                                  | Encodes the path parameters and appends the filters you supply.                                         |
| `await todo.parseSearchParams(props, options?)`               | Reads `props.searchParams` on a [page](e2e/app/app/todos/%5BtodoId%5D/page.tsx).                        |
| `await todoApi.parseSearchParams(request, context, options?)` | Reads `request.nextUrl.searchParams` in a [Route Handler](e2e/app/app/api/todos/%5BtodoId%5D/route.ts). |

Each `href` starts with a new query. To keep the current filters, pass the parsed values as the last argument.
For redirects, pass the original page props or the `NextRequest` and `RouteContext` without decoding path parameters.

### 2.2 Path parameters

| Template                | Path argument                 | Path                |
| ----------------------- | ----------------------------- | ------------------- |
| `/todos`                | None                          | `/todos`            |
| `/todos/[todoId]`       | `{ todoId: "a/b" }`           | `/todos/a%2Fb`      |
| `/files/[...path]`      | `{ path: ["home", "notes"] }` | `/files/home/notes` |
| `/archive/[[...parts]]` | `{}` or no argument           | `/archive`          |

`href` encodes each raw string or number once. Empty segments, `.`, and `..` cause a `TypeError`.
Catch-all parameters take a nonempty array. To skip an optional catch-all, use `archive.href({}, { page: 2 })` with a search definition.

Some Next.js versions return HTTP 500 for page IDs that contain `%`.
If your IDs can contain `%`, use a version that passes the [route tests](e2e/tests/routes.spec.ts), such as 16.4.6 or 16.5.2.

<details>
<summary>Generated types, custom paths, and Next.js compatibility</summary>

The [todo app](e2e/app/next.config.ts) sets `typedRoutes: true`.
Run `next typegen`, `next dev`, or `next build` to refresh `PageProps` and `RouteContext`.

For paths outside the generated types, `route("/legacy/[id]", { typedRoutes: false })` skips the path check.
TypeScript still checks template parameters. The package declarations still require `PageProps`.

For the ID `100%`, `href` returns `/todos/100%25`.
Next.js 16.0.10, 16.0.11, 16.1.7, 16.2.12, and 16.3.8 can fail before the page runs.
The peer dependency excludes only 16.0.11.

</details>

### 2.3 Invalid filters

`parseSearchParams` redirects by default. To keep the URL and use the same defaults as [`filters.parse`](#12-defaults-and-errors), pass `{ onInvalid: "fallback" }`.

| `onInvalid`  | Result for `/todos/42?page=0&labels=home`                           |
| ------------ | ------------------------------------------------------------------- |
| `"redirect"` | Redirects to `/todos/42?labels=home`.                               |
| `"fallback"` | Keeps the URL and returns `{ page: 1, labels: ["home"], q: null }`. |
| `"throw"`    | Rejects with a `ZodError` at `["page"]`.                            |

A redirect removes every occurrence of each invalid key. It keeps blank fields, explicit defaults, and unrelated keys.
Redirects require the Next.js runtime.
In a custom `.refine()` check, return `false` on failure. Throwing your own `ZodError` can cause the redirect to remove an unrelated key.

## 3. Client URL state

`useSearchParamsState(definition, defaults?)` shares pending edits across controls that use the same definition.
Define `filters` outside the component. A new definition on each render cancels unsent edits.

<!-- prettier-ignore -->
```tsx
// app/todos/home-filter.tsx
"use client";

import { useSearchParamsState } from "nextjs-plus/search-params/client";
import { filters } from "./filters";

export function HomeFilter() {
	const { set, isPending } = useSearchParamsState(filters, { history: "push" });

	return (
		<button aria-busy={isPending} onClick={() => set({ labels: ["home"], page: null })}>
			Home
		</button>
	);
}
```

At `/todos?page=2&labels=work`, **Home** changes the URL to `/todos?labels=home`.
**Back** restores page 2 and the work label.

### 3.1 Updates and history

| Return value           | Behavior                                                                                                       |
| ---------------------- | -------------------------------------------------------------------------------------------------------------- |
| `values`               | Includes pending edits before the server responds.                                                             |
| `isPending`            | Stays true during the debounce delay and server request.                                                       |
| `set(patch, options?)` | Updates the supplied fields. Use `null` to clear a field. Invalid writes throw a `ZodError` before navigation. |
| `reset(options?)`      | Removes all declared filters. The URL fragment stays intact.                                                   |
| `cancelPending()`      | Discards unsent edits across the page. Requests already sent continue.                                         |

`set` and `reset` can override the hook defaults. Only `set` accepts `debounceMs`.

| Option                      | Default                                                  | Other choice                                                           |
| --------------------------- | -------------------------------------------------------- | ---------------------------------------------------------------------- |
| `navigation`                | `"server"` requests fresh results.                       | `"shallow"` updates browser history without a server request.          |
| `history`                   | `"replace"` edits the current entry.                     | `"push"` adds a history entry.                                         |
| `unknownKeys`               | `"keep"` preserves unrelated parameters.                 | `"drop"` removes them.                                                 |
| `selectHistoryState(state)` | Shallow replacement clears app state in `history.state`. | Return an object with your app's fields or `null`.                     |
| `debounceMs`                | `0` sends the request immediately.                       | A positive number delays the server request by that many milliseconds. |

### 3.2 Debounced search

```ts
set({ q: "milk", page: null }, { debounceMs: 300 });
```

The [search input](e2e/app/app/todos/status-filter.tsx) shows each edit immediately.
Each edit restarts the timer. An immediate server update sends all pending edits for the same definition together.

<details>
<summary>Concurrent updates and browser history</summary>

- Each definition has one timer. When a control unmounts, the hook discards only the unsent fields that control last edited.
- The hook skips a request if the query matches the pending request or, when idle, the current URL.
- A shallow update waits for a pending server request. It leaves the debounce timer for other fields unchanged.
- Only shallow replacements call `selectHistoryState`. Copying private Next.js fields can prevent router updates.

</details>

### 3.3 Links that ask for confirmation

**Back**, **Forward**, and ordinary links cancel pending edits.
If a click handler or `onNavigate` can block navigation, add `data-search-params="manual"` to the link.
Call `cancelPending()` only after the user confirms.

## 4. Form data

`parseFormData(schema, formData, options?)` reads all values for each declared field in a Client Component or Server Action.
Pass the original `FormData`. `Object.fromEntries(formData)` would discard all but the last label.

<!-- prettier-ignore -->
```ts
// app/todos/filter-form.ts
import { formFields, parseFormData } from "nextjs-plus/form-data";
import { z } from "zod";
import { label, page } from "./filters";

const schema = z.object({
	page: page.nullable(),
	labels: z.array(label).default([]),
});

export const fields = formFields(schema);

export function readFilters(formData: FormData) {
	return parseFormData(schema, formData);
}
```

For `page=&labels=home&labels=work`, the parser returns `{ page: null, labels: ["home", "work"] }` in `result.data`.
Passing `result.data` to [`set`](#31-updates-and-history) restores page 1 and keeps both labels.

### 4.1 Results and errors

| API                                         | Result                                                                                                                    |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `formFields(schema)`                        | Returns typed names for controls such as `<select name={fields.labels} multiple>`.                                        |
| `parseFormData(schema, formData, options?)` | Returns a synchronous Zod result. The original entries stay intact.                                                       |
| `result.success === true`                   | `result.data` contains the validated values. The [todo controls](e2e/app/app/todos/status-filter.tsx) pass them to `set`. |
| `result.success === false`                  | `result.error.issues` identifies invalid fields and list indices.                                                         |

Use a flat Zod object with synchronous fields. Unsupported fields such as unions, nested objects, and nested arrays throw a `TypeError`.

### 4.2 Field rules

| Input           | Result                                                                                                             |
| --------------- | ------------------------------------------------------------------------------------------------------------------ |
| Missing control | Zod applies the field's optional or default rules.                                                                 |
| Empty text      | Strings keep `""`. A blank number, date, or boolean becomes `null` if nullable. Otherwise the scalar stays absent. |
| Repeated name   | Arrays keep every value in order. A repeated scalar fails, even if the values match.                               |
| Checkbox        | `on` and `true` mean true. `false` means false. An unchecked box submits no value.                                 |
| Number          | Uses the [URL decimal format](#13-field-types) unless you set `locale`.                                            |
| Date            | `z.iso.date()` keeps calendar dates as text. `z.date()` requires a timestamp with a time zone.                     |
| File            | `z.file()` keeps named files, even empty ones. An unnamed empty file counts as missing.                            |

### 4.3 Options

| Option          | Behavior                                                                                                  |
| --------------- | --------------------------------------------------------------------------------------------------------- |
| `locale`        | Uses local decimal and grouping separators. With `"de-DE"`, `"2,5"` means `2.5`.                          |
| `nativeNumbers` | Lists numeric fields that always use a decimal point, such as `["page"]` for `<input type="number">`.     |
| `extra`         | Adds trusted values such as `{ authorId }` on the server. Parsing fails if the form submits the same key. |

<details>
<summary>Schema and decoding rules</summary>

- The parser ignores undeclared controls and Next.js `$ACTION_` metadata. Both helpers reject symbol keys, `__proto__`, and names with unpaired Unicode surrogates.
- The parser decodes values before Zod runs, including `z.coerce` fields. For pipes, the input schema determines how to decode the field. Enum choices must share one type.
- Decoding errors return a `ZodError`. If decoding succeeds, the parser calls `schema.safeParse` once.
- Localized numbers require digits 0 through 9 and valid grouping. Negative numbers accept `-` or the locale's negative prefix.
- Unknown keys in `extra` or `nativeNumbers` throw a `TypeError`. Each field in `nativeNumbers` must accept a number or an array of numbers.

</details>

## Development

With Node.js 26 and npm, run the [todo app](e2e/app/app/todos) from the repository root.

```sh
npm ci
npm run e2e:prepare
npm run dev -w e2e/app
```

Open the [filtered list](http://localhost:3000/todos?status=open&page=2&labels=home&labels=work).
Select **Done** to switch from **Buy milk** on page 2 to **Water the plants** on page 1.
The URL keeps both labels.

After library changes, run `npm run e2e:prepare` again to refresh the packed copy.
The [contributor guide](CONTRIBUTING.md) covers tests, supported versions, and releases.

## Roadmap

| Planned API                  | Purpose                                                                    |
| ---------------------------- | -------------------------------------------------------------------------- |
| Cache tags and gated queries | Invalidate related data and check access on every read.                    |
| Server Actions               | Handle typed results and errors consistently across forms and buttons.     |
| Forms                        | Share validation with the server and keep edits after a failed submission. |
| Pagination                   | Calculate offsets and handle pages that disappear after a deletion.        |
| Drizzle and Postgres         | Map constraint violations to field errors.                                 |
| ESLint plugin                | Flag missing cache tags and accidental exports of unguarded queries.       |

## Design principles

We review each public API in the [todo app](e2e/app/app) against these criteria.

- Each helper solves a recurring App Router or React problem and imports only the dependencies it needs.
- TypeScript infers types from application code. Filters, forms, and Server Actions can share Zod fields.
- Callers can override defaults and use `searchParams`, `useActionState`, and `"use cache"` directly.
- Unit tests cover behavior. Type tests check inference and invalid calls. Playwright tests exercise the packaged library in Next.js.
