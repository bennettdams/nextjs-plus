# nextjs-plus

Type-safe helpers for everyday Next.js App Router tasks: URL filters, links, forms, Server Actions, and cache tags.

Write your Zod schemas once and share them between the browser and the server.
The helpers can be used together, but each works on its own, so you can adopt one at a time.

## TL;DR

Find **Buy milk** in a filtered list, rename it to **Buy oat milk**, and show the new title on the list and the detail page.

🧩 marks helpers from **nextjs-plus**. 💡 marks code you write for your app.

1. **[Search params](#1-search-params)** · `nextjs-plus`

   🧩 Use `param` to define how the server and the client read each query value.

   💡 Read `?page=2&labels=home&labels=work` as page **2** with both **home** and **work** selected.

   ```ts
   // 💡 Choose the labels a todo can have
   const label = z.enum(["home", "work"]);

   // 🧩 Describe the page number, repeated labels, and search text
   const filters = defineSearchParams({
     page: param.number(z.number().int().positive()).default(1),
     labels: param.list(label),
     q: param.string(),
   });

   // 🧩 Parse the query on the server or the client
   const values = filters.parse(new URLSearchParams("page=2&labels=home&labels=work"));
   // { page: 2, labels: ["home", "work"], q: null }
   ```

2. **[Typed routes](#2-typed-routes)** · `nextjs-plus`

   🧩 Check paths against your Next.js routes and validate path parameters when you build links or read requests.

   💡 Link to **Buy milk** at `/todos/42` and keep the page number and both labels in the URL.

   ```tsx
   // 🧩 Check the todo ID on the way in and out
   const params = { todoId: param.string(z.string().regex(/^\d+$/)) };
   const todo = route("/todos/[todoId]", { params, search: filters });

   // 💡 Link to the selected todo
   function TodoLink() {
     // 🧩 Keep the current filters in the link
     const href = todo.href({ todoId: "42" }, values);
     return <Link href={href}>Buy milk</Link>;
   }
   // /todos/42?page=2&labels=home&labels=work
   ```

3. **[Client URL state](#3-client-url-state)** · `nextjs-plus/client`

   🧩 Update URL filters from a Client Component and show the new selection while Next.js loads the results.

   💡 Add a **Home** button that shows the first page of home todos and lets **Back** restore the previous filters.

   ```tsx
   "use client";

   // 💡 Show only home todos when the user clicks Home
   export function HomeFilter() {
     // 🧩 Add a history entry so Back restores the filters
     const { set } = useSearchParamsState(filters, { history: "push" });
     return <button onClick={() => set({ labels: ["home"], page: null })}>Home</button>;
   }
   // The URL becomes /todos?labels=home. Back restores page 2 and both labels.
   ```

4. **[Form data](#4-form-data)** · `nextjs-plus`

   🧩 Validate `FormData` with Zod and keep every value for fields that accept multiple entries.

   💡 Trim the spaces around **Buy oat milk** and reject a blank title.

   ```ts
   // 💡 Reject titles that contain only spaces
   const renameSchema = z.object({
     title: z.string().trim().min(1, "Enter a title."),
   });

   const form = new FormData();
   form.set("title", "  Buy oat milk  ");

   // 🧩 Read the form and apply the schema
   const result = parseFormData(renameSchema, form);
   // { success: true, data: { title: "Buy oat milk" } }
   ```

5. **[Action results](#5-action-results)** · `nextjs-plus/server`

   🧩 Return typed data or errors from a Server Action so the form can match each error to its field.

   💡 Write a `renameTodo` action that checks ownership, saves the new title, and returns it to the editor.

   ```ts
   "use server";

   // 💡 Your Server Action for renaming a todo
   export async function renameTodo(id: string, _previous: unknown, form: FormData) {
     // 🧩 Keep each validation message with its field
     const result = parseFormData(renameSchema, form);
     if (!result.success) return fail.fromSchema(result.error);

     // 💡 Check ownership and save the title
     const saved = await saveTitle(id, result.data.title);

     // 🧩 Return a form error or the saved title
     if (!saved) return fail.root("Todo unavailable.");
     return ok({ title: saved.title });
   }
   ```

6. **[Action callbacks](#6-action-callbacks)** · `nextjs-plus/client`

   🧩 Run a client callback once for each success or error a Server Action returns.

   💡 Show **Saved "Buy oat milk"** after a successful rename or the first error message if the save fails.

   ```ts
   "use client";

   export function useRenameTodo(id: string, notify: (message: string) => void) {
     // 🧩 Run one callback per action result
     const save = withCallbacks(renameTodo.bind(null, id), {
       // 💡 Show the saved title or the first error
       onSuccess: ({ title }) => notify(`Saved "${title}"`),
       onError: ({ issues }) => notify(issues[0].message),
     });
     return useActionState(save, null);
   }
   ```

7. **[Action forms](#7-action-forms)** · `nextjs-plus/client`

   🧩 Connect a form to a Zod schema and a Server Action to validate input in the browser and display field errors.

   💡 Build a title editor that shows "Enter a title." below a blank input and disables **Save** while the action runs.

   ```tsx
   "use client";

   export function RenameForm({ id, title }: { id: string; title: string }) {
     // 🧩 Connect the schema to the Server Action
     const form = useActionForm(renameSchema, renameTodo.bind(null, id));

     // 💡 Show title errors below the input
     return (
       <form {...form.props}>
         <label>
           Title <input {...form.fieldProps("title")} defaultValue={form.saved?.title ?? title} />
         </label>
         <p id={form.errorId("title")}>{form.fieldError("title")}</p>
         <p role="alert">{form.rootErrors.join(" ")}</p>
         <button disabled={form.isPending}>Save</button>
       </form>
     );
   }
   ```

8. **[Cache helpers](#8-cache-helpers)** · `nextjs-plus/server`

   🧩 Define typed cache tags once and reuse them to refresh related views after a write.

   💡 Refresh the todo page and the **home** list so both show **Buy oat milk**.

   ```ts
   type Label = "home" | "work";

   // 🧩 Define tags for individual todos and lists
   const tags = defineCacheTags({
     todo: tag((workspaceId: string, id: string) => [workspaceId, id]),
     list: tag((workspaceId: string, label: Label) => [workspaceId, label]),
   });

   // 💡 Call this from saveTitle after the write succeeds
   function refreshTodo(workspaceId: string, todo: { id: string; label: Label }) {
     // 🧩 Refresh the todo and its list together
     updateTags(tags.todo(workspaceId, todo.id), tags.list(workspaceId, todo.label));
   }
   ```

## Table of contents

- [TL;DR](#tldr)
- [Installation](#installation)
  - [Requirements](#requirements)
  - [Choose an import](#choose-an-import)
- [Features](#features)
  1. [Search params](#1-search-params)
  2. [Typed routes](#2-typed-routes)
  3. [Client URL state](#3-client-url-state)
  4. [Form data](#4-form-data)
  5. [Action results](#5-action-results)
  6. [Action callbacks](#6-action-callbacks)
  7. [Action forms](#7-action-forms)
  8. [Cache helpers](#8-cache-helpers)
- [Development](#development)
- [Roadmap](#roadmap)
- [Design principles](#design-principles)

## Installation

```sh
npm install nextjs-plus
```

### Requirements

This library is new. Use it at your own risk. It requires the Next.js 16 App Router (except [16.0.11](#22-path-parameters)), TypeScript, React 19, and Zod `^4.4.0`.
Features that run in the browser need JavaScript.

`route` checks your paths against the route types Next.js generates for your app.
Run `next typegen` to create them before a standalone type check, including in CI. Both `next dev` and `next build` also create them.
Until the types exist, `route` rejects every path.

Include `.next/types/**/*.ts` in your `tsconfig.json` and use `"moduleResolution": "bundler"`.

Enable typed routes in [`next.config.ts`](examples/todo-app/next.config.ts) so TypeScript also checks the paths you pass to `Link` and `router.push` without a helper.

```ts
import type { NextConfig } from "next";

// 💡 Check links against the routes in your app
const config: NextConfig = { typedRoutes: true };

export default config;
```

### Choose an import

| Where the code runs                                   | Import               | Available helpers                                             |
| ----------------------------------------------------- | -------------------- | ------------------------------------------------------------- |
| Shared between server and client                      | `nextjs-plus`        | Search params, typed routes, and form data                    |
| Server Components, Server Actions, and Route Handlers | `nextjs-plus/server` | Shared helpers, action results, and cache helpers             |
| Client Components                                     | `nextjs-plus/client` | Shared helpers, URL state, action callbacks, and action forms |

The [todo app](examples/todo-app/app/todos/actions.ts) uses named imports. All three entry points also support namespace imports.
For example, use `import * as np from "nextjs-plus/server"` in [`renameTodo`](#5-action-results) to call `np.parseFormData`, `np.fail.fromSchema`, and `np.ok`.
Import React hooks by name so ESLint can check the Rules of Hooks.

The examples simplify the [todo app](#development) to focus on renaming a todo. The app uses UUIDs where the examples use `42`.

## Features

### 1. Search params

Open `/todos?page=2&labels=home&labels=work`. The URL contains the string `"2"` and two values for `labels`.
The list needs a number and an array. Define those rules once so the page and its filter controls agree.

```ts
// app/todos/filters.ts
import { defineSearchParams, param, type InferSearchParams } from "nextjs-plus";
import { z } from "zod";

// 💡 Define the labels available in the todo list
export const label = z.enum(["home", "work"]);

// 🧩 Use page 1 when the URL omits the page number
export const filters = defineSearchParams({
  page: param.number(z.number().int().positive()).default(1),
  labels: param.list(label),
  q: param.string(),
});

// 🧩 Infer the type of the parsed filters
export type Filters = InferSearchParams<typeof filters>;
```

#### 1.1 Reads and writes

Use `parse` to read the filters and `serialize` to build a new query.
When you go back to page 1, the URL can omit `page` because 1 is the default.

```ts
// 💡 Start with the query from the todo list
const query = new URLSearchParams("page=2&labels=home&labels=work");

// 🧩 Read the page as a number and the labels as an array
const values = filters.parse(query);
// { page: 2, labels: ["home", "work"], q: null }

// 🧩 Omit the default page from the URL
filters.serialize({ ...values, page: 1 }).toString();
// "labels=home&labels=work"
```

| API                                 | What it does                                                                                  |
| ----------------------------------- | --------------------------------------------------------------------------------------------- |
| `filters.parse(input, options?)`    | Reads a `URLSearchParams` or a page's `searchParams`. Returns a promise only if you pass one. |
| `filters.serialize(values)`         | Returns a new `URLSearchParams`. Leaves out defaults and unknown keys.                        |
| `filters.keys`                      | The parameter names. `filters.keys.page` is `"page"`.                                         |
| `filters.defaults`                  | `{ page: 1, labels: null, q: null }`.                                                         |
| `InferSearchParams<typeof filters>` | The parsed type. Fields with a default are never `null`.                                      |

In a Server Component, use `await filters.parse(props.searchParams)`.
In a Client Component, use `filters.parse(useSearchParams())`, or [update the URL with the hook](#3-client-url-state).

#### 1.2 Defaults and errors

Missing, empty, and invalid values fall back to the default, or to `null` if there is none.
Defaults are checked against the schema when you define the field.

| Call                                                   | Result                                       |
| ------------------------------------------------------ | -------------------------------------------- |
| `filters.parse({ page: "0" })`                         | `page` falls back to `1`.                    |
| `filters.parse({ page: "0" }, { onInvalid: "throw" })` | Throws a `ZodError` listing every bad field. |
| `filters.serialize({ page: 0 })`                       | Throws a `ZodError` for `page`.              |
| `filters.serialize({ page: null })`                    | Removes `page`. The next read returns `1`.   |

#### 1.3 Field types

Use `param` for both search and [path parameters](#22-path-parameters).
Each field takes an optional Zod schema. `param.list` needs a schema for its items.

| Field                    | Accepts in the URL                                                        |
| ------------------------ | ------------------------------------------------------------------------- |
| `param.string(schema?)`  | Any text. Keeps spaces and leading zeros.                                 |
| `param.number(schema?)`  | Plain decimals such as `-1.5`. Not `+1`, `1e2`, or values with spaces.    |
| `param.boolean(schema?)` | Only `true` and `false`.                                                  |
| `param.date(schema?)`    | ISO timestamps with a time zone, such as `2026-01-31T09:00Z`. Writes UTC. |
| `param.list(item)`       | Repeated keys, such as `labels=home&labels=work`. Keeps order.            |

Scalar fields use the first value if a key appears more than once.
The helpers convert the text before Zod sees it, so `z.coerce.number()` still rejects `1e2`.
Schemas must be synchronous. Unions, pipes, and transforms aren't supported.
A schema can rewrite text, for example with `.trim()`, `.toLowerCase()`, or `.normalize()`, if a second run changes nothing. It can't rewrite numbers or dates.
To annotate a field that you share between files, import the `ParamField` type.

<details>
<summary>Edge cases</summary>

- In `labels=home&labels=`, the empty item makes the whole list invalid.
- When writing, `null`, `""`, and `[]` remove a field. `undefined` throws.
- In a query, `param.number` rounds integers beyond `Number.MAX_SAFE_INTEGER`. Use `param.string` for larger IDs.
- Encode the `+` in a time zone offset as `%2B` in the URL.

</details>

### 2. Typed routes

When you open **Buy milk**, the link should keep the page number and labels so you can return to the same list.
Pass `filters` as the `search` option on both routes.
TypeScript checks each path against the routes Next.js generates and flags missing parameters such as `todoId`.
Add `params` to validate the ID in links and incoming requests. Here the ID is a string of digits, so `"42"` stays a string.

```ts
// app/routes.ts
import { param, route } from "nextjs-plus";
import { z } from "zod";
import { filters } from "./todos/filters";

// 🧩 Share the ID check between the page and the API
const params = { todoId: param.string(z.string().regex(/^\d+$/)) };

// 💡 Group the todo routes in one file
export const routes = {
  // 🧩 Use the same filters for each route
  todos: route("/todos", { search: filters }),
  todo: route("/todos/[todoId]", { params, search: filters }),
  todoApi: route("/api/todos/[todoId]", { params, search: filters }),
};
```

#### 2.1 Links and requests

`href` starts with an empty query. Pass the current filters as the second argument for a route with path parameters.

```tsx
// app/todos/todo-link.tsx
import Link from "next/link";
import { routes } from "../routes";
import type { Filters } from "./filters";

type Props = { todo: { id: string; title: string }; values: Filters };

// 💡 Display the title as a link
export function TodoLink({ todo, values }: Props) {
  // 🧩 Encode the todo ID and append the filters
  const href = routes.todo.href({ todoId: todo.id }, values);
  return <Link href={href}>{todo.title}</Link>;
}
```

For todo `42` and the [filters from section 1](#11-reads-and-writes), the link opens `/todos/42?page=2&labels=home&labels=work`.
On the [todo page](examples/todo-app/app/todos/%5BtodoId%5D/page.tsx), read the query again to build the return link.

```tsx
// app/todos/[todoId]/back-link.tsx
import Link from "next/link";
import { routes } from "../../routes";

// 💡 Link back to the filtered list
export async function BackLink(props: PageProps<"/todos/[todoId]">) {
  // 🧩 Keep the filters in the return link
  const values = await routes.todo.parseSearchParams(props);
  return <Link href={routes.todos.href(values)}>Back to todos</Link>;
}
```

| Call                                                       | What it does                                                                                 |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `routes.todos.href(search?)`                               | Returns a link to the list.                                                                  |
| `routes.todo.href(params, search?)`                        | Fills in the path parameters and adds the query.                                             |
| `await routes.todo.parseParams(props)`                     | Reads and validates the ID in a page.                                                        |
| `await routes.todoApi.parseParams(request, context)`       | Reads and validates the ID in a Route Handler.                                               |
| `await routes.todo.parseSearchParams(props)`               | Reads the query in a [page](examples/todo-app/app/todos/%5BtodoId%5D/page.tsx).              |
| `await routes.todoApi.parseSearchParams(request, context)` | Reads the query in a [Route Handler](examples/todo-app/app/api/todos/%5BtodoId%5D/route.ts). |

#### 2.2 Path parameters

Open `/todos/42` and pass the page props to `parseParams`. It returns `{ todoId: "42" }`.
Pass the result straight to `href` to link to the same todo.

```tsx
// app/todos/[todoId]/api-link.tsx
import { routes } from "../../routes";

// 💡 Link to the API for the current todo
export async function ApiLink(props: PageProps<"/todos/[todoId]">) {
  // 🧩 Validate the ID and keep the current filters
  const params = await routes.todo.parseParams(props);
  const values = await routes.todo.parseSearchParams(props);
  return <a href={routes.todoApi.href(params, values)}>View todo JSON</a>;
}
```

- When you supply `params`, define every dynamic segment with `param.string()` or `param.number()`. Both accept a Zod schema.
- For numeric IDs, use `param.number(z.number().int().positive())`. Then `parseParams` returns the number `42` and `href` requires a number. The [decimal rules](#13-field-types) also apply to paths.
- Path parameters reject integers beyond `Number.MAX_SAFE_INTEGER`, because JavaScript could round them to a different ID. Use `param.string()` for larger IDs.
- With a numeric ID, `/todos/42` and `/todos/042` open the same page. `href` always writes `/todos/42`. If search engines index the page, use that link as its [canonical URL](https://nextjs.org/docs/app/api-reference/functions/generate-metadata#alternates).
- For a catch-all such as `[...path]`, the field checks each segment. Only `[[...parts]]` allows omission. Defaults and `param.list()` apply only to search parameters.
- By default, `parseParams` calls `notFound()` for an invalid path value. Pass `{ onInvalid: "throw" }` as the last argument to get a `ZodError` instead. Invalid writes to a declared field throw a `ZodError`.
- In a Route Handler, `notFound()` returns status 404. If a page calls `parseParams` inside `<Suspense>`, the user sees the not-found page, but the status stays 200 because Next.js has already started the response.

Without `params`, `href` accepts strings and numbers for each segment. Read incoming values from Next.js directly. These examples omit `params`.

| Template                | Argument                      | Path                |
| ----------------------- | ----------------------------- | ------------------- |
| `/todos/[todoId]`       | `{ todoId: "a/b" }`           | `/todos/a%2Fb`      |
| `/files/[...path]`      | `{ path: ["home", "notes"] }` | `/files/home/notes` |
| `/archive/[[...parts]]` | `{}` or nothing               | `/archive`          |

Pass raw values. `href` encodes them once. Empty segments, `.`, and `..` throw a `TypeError`, or a `ZodError` if you supply `params`.

After you add or rename a page or Route Handler, [regenerate the route types](#requirements).
For a path Next.js doesn't know about, use `route("/legacy/[id]", { typedRoutes: false })`.

Some Next.js versions (16.0.10, 16.0.11, 16.1.7, 16.2.12, 16.3.8) return HTTP 500 for page IDs that contain `%`.
If your IDs can contain `%`, use a version that passes the [route tests](e2e/tests/routes.spec.ts), such as 16.4.6 or 16.5.2.

#### 2.3 Invalid filters

By default, `parseSearchParams` redirects to a URL without the invalid values.
Use `onInvalid` to change how the route handles invalid values.

| `onInvalid`            | Result for `/todos/42?page=0&labels=home`                           |
| ---------------------- | ------------------------------------------------------------------- |
| `"redirect"` (default) | Redirects to `/todos/42?labels=home`.                               |
| `"fallback"`           | Keeps the URL and returns `{ page: 1, labels: ["home"], q: null }`. |
| `"throw"`              | Throws a `ZodError` for `page`.                                     |

In a custom `.refine()` check, return `false` instead of throwing, so the redirect removes the right key.

### 3. Client URL state

Back on the list, select **Home** to see only home todos.
`useSearchParamsState` updates the controls immediately while Next.js loads the results.
Pass `null` to remove `page` from the URL and return to page 1.

```tsx
// app/todos/home-filter.tsx
"use client";

import { useSearchParamsState } from "nextjs-plus/client";
import { filters } from "./filters";

export function HomeFilter() {
  // 🧩 Let Back restore the previous filters
  const { values, set, isPending } = useSearchParamsState(filters, { history: "push" });

  // 💡 Highlight Home when no other label is selected
  const homeOnly = values.labels?.length === 1 && values.labels[0] === "home";

  return (
    <button
      aria-pressed={homeOnly}
      aria-busy={isPending}
      // 🧩 Remove page to return to page 1
      onClick={() => set({ labels: ["home"], page: null })}
    >
      Home
    </button>
  );
}
```

The URL changes from `/todos?page=2&labels=home&labels=work` to `/todos?labels=home`. With `history: "push"`, **Back** restores page 2 and both labels.

Define `filters` outside the component so all controls share pending changes.
Creating a new definition on each render discards unsent changes.

#### 3.1 Updates and history

| Return value           | What it does                                                            |
| ---------------------- | ----------------------------------------------------------------------- |
| `values`               | The current filters, including changes the server hasn't seen yet.      |
| `isPending`            | `true` until the server responds.                                       |
| `set(patch, options?)` | Changes the given fields. `null` removes a field. Invalid values throw. |
| `reset(options?)`      | Removes all declared filters.                                           |
| `cancelPending()`      | Drops changes that haven't been sent yet.                               |

Set options on the hook or override them for one update.

| Option        | Default                                | Alternative                                     |
| ------------- | -------------------------------------- | ----------------------------------------------- |
| `navigation`  | `"server"` loads fresh results.        | `"shallow"` changes only the URL.               |
| `history`     | `"replace"` updates the current entry. | `"push"` adds a new entry, so Back works.       |
| `unknownKeys` | `"keep"` keeps other query parameters. | `"drop"` removes them.                          |
| `debounceMs`  | `0` sends the request immediately.     | A delay in milliseconds. Only `set` accepts it. |

For shallow updates, `selectHistoryState(state)` decides which of your app's fields to keep in `history.state`.

#### 3.2 Debounced search

Type `milk` in the [search input](examples/todo-app/app/todos/status-filter.tsx) to find **Buy milk**.
The input shows every keystroke. The hook waits 300 ms after the last keystroke before it requests new results.

```tsx
// app/todos/search.tsx
"use client";

import { useSearchParamsState } from "nextjs-plus/client";
import { filters } from "./filters";

// 💡 Search todos as the user types
export function Search() {
  // 🧩 Read the latest text, including pending changes
  const { values, set } = useSearchParamsState(filters);
  return (
    <input
      type="search"
      aria-label="Search todos"
      value={values.q ?? ""}
      // 🧩 Wait 300 ms after the last keystroke
      onChange={(event) => set({ q: event.target.value, page: null }, { debounceMs: 300 })}
    />
  );
}
```

#### 3.3 Links that ask for confirmation

**Back**, **Forward**, and normal links cancel pending changes.
If a link can block navigation, for example to ask "Discard changes?", add `data-search-params="manual"` to it.
Then call `cancelPending()` yourself once the user confirms.

### 4. Form data

Open **Buy milk** and change the title to **Buy oat milk**.
Share a Zod schema between the form and the Server Action. Both trim spaces and reject an empty title.

```ts
// app/todos/rename-schema.ts
import { formFields } from "nextjs-plus";
import { z } from "zod";

// 💡 Trim the title and reject empty text
export const renameSchema = z.object({
  title: z.string().trim().min(1, "Enter a title."),
});

// 🧩 Get typed names for the form controls
export const fields = formFields(renameSchema);
```

`formFields` gives you typed names for HTML controls. For example, `<input name={fields.title} />` submits a field named `title`.

#### 4.1 Results and errors

Pass the original `FormData` to `parseFormData`. You can try both outcomes without rendering the form.

```ts
import { parseFormData } from "nextjs-plus";
import { fields, renameSchema } from "./rename-schema";

// 💡 Try a title with extra spaces
const form = new FormData();
form.set(fields.title, "  Buy oat milk  ");

// 🧩 Read the title after Zod trims it
const result = parseFormData(renameSchema, form);
if (result.success) {
  console.log(result.data.title); // "Buy oat milk"
}

// 💡 Try the same form with a blank title
form.set(fields.title, "   ");
const invalid = parseFormData(renameSchema, form);
if (!invalid.success) {
  console.log(invalid.error.issues[0]?.message); // "Enter a title."
}
```

The schema must be a flat `z.object` with synchronous fields. Nested objects and unions throw a `TypeError`.

#### 4.2 Field rules

| Input         | Result                                                                                             |
| ------------- | -------------------------------------------------------------------------------------------------- |
| Missing field | Zod applies the field's `optional` or `default` rule.                                              |
| Empty text    | Strings stay `""`. An empty number, date, or boolean becomes `null` if allowed, otherwise missing. |
| Repeated name | Arrays keep every value. A non-array field fails.                                                  |
| Checkbox      | `on` and `true` mean checked. An unchecked box sends nothing.                                      |
| Number        | Uses [URL number rules](#13-field-types), unless you set `locale`.                                 |
| Date          | Use `z.iso.date()` for a calendar date. `z.date()` needs a full timestamp with a time zone.        |
| File          | `z.file()` keeps any file with a name. An empty file without a name counts as missing.             |

For a group of checkboxes, use an array so you keep every checked value.
For example, the [list filters](#1-search-params) can reuse the `label` schema for both checkboxes.

```ts
import { parseFormData } from "nextjs-plus";
import { z } from "zod";
import { label } from "./filters";

// 💡 Allow any number of selected labels
const labelsSchema = z.object({ labels: z.array(label).default([]) });
const form = new FormData();
form.append("labels", "home");
form.append("labels", "work");

// 🧩 Keep both values submitted under the same name
const result = parseFormData(labelsSchema, form);
// { success: true, data: { labels: ["home", "work"] } }
```

Use plain field names. Line breaks and `%` in a name can change during upload.

#### 4.3 Options

| Option          | What it does                                                                              |
| --------------- | ----------------------------------------------------------------------------------------- |
| `locale`        | Reads numbers in a local format. With `"de-DE"`, `"2,5"` means `2.5`.                     |
| `nativeNumbers` | Fields from `<input type="number">`, which always use a dot. For example, `["hours"]`.    |
| `extra`         | Adds trusted server values, such as `{ authorId }`. Fails if the form sends the same key. |

Use `extra` when a schema needs a value that the user must not choose, such as the author of a todo.
Read that value on the server and pass `extra` as a plain object.

```ts
// app/todos/read-rename.ts
import { parseFormData } from "nextjs-plus/server";
import { z } from "zod";
import { renameSchema } from "./rename-schema";

// 💡 Add the author to the fields from the form
const authoredSchema = renameSchema.extend({ authorId: z.string() });

export function readRename(form: FormData, session: { userId: string }) {
  // 🧩 Take the author from the session and reject a form that sends its own
  return parseFormData(authoredSchema, form, { extra: { authorId: session.userId } });
}
// { success: true, data: { title: "Buy oat milk", authorId: "u1" } }
```

The todo app does this when you [complete or delete a todo](examples/todo-app/app/todos/actions.ts).
Fields that the schema doesn't declare are ignored.

### 5. Action results

The Server Action validates the title even if the browser already checked it.
Return `ok` with the saved title, `fail.fromSchema` for invalid input, or `fail.root` for a problem with the whole form.

```ts
// app/todos/actions.ts
"use server";

import { fail, ok, parseFormData } from "nextjs-plus/server";
import { getWorkspace } from "../workspace/store";
import { refreshTodo } from "./refresh";
import { renameSchema } from "./rename-schema";

// 💡 Rename the todo selected in the editor
export async function renameTodo(id: string, _previous: unknown, form: FormData) {
  if (!(form instanceof FormData)) return fail.root("Invalid submission.");

  // 🧩 Return validation errors with their field names
  const result = parseFormData(renameSchema, form);
  if (!result.success) return fail.fromSchema(result.error);

  // 💡 Save the title only if the user owns the todo
  const saved = await saveTitle(id, result.data.title);

  // 🧩 Return a form error or the saved title
  if (!saved) return fail.root("Todo unavailable.");
  return ok({ title: saved.title });
}

// 💡 Find the todo in the current user's workspace
async function saveTitle(id: string, title: string) {
  const workspace = await getWorkspace();
  if (!workspace) return;

  const todo = workspace.todos.find((item) => item.id === id && item.authorId === workspace.userId);
  if (!todo) return;

  todo.title = title;
  refreshTodo(workspace.id, todo);
  return { title: todo.title };
}
```

`saveTitle` is application code. It checks ownership in the [example app's in-memory store](examples/todo-app/app/workspace/store.ts) and [refreshes both cached views](#83-refresh-related-views).
In your app, use your own session and database here.

The form binds the todo ID with `renameTodo.bind(null, id)`.
React then supplies the previous result and the submitted `FormData`. The action ignores the previous result, so the parameter is named `_previous`.

#### 5.1 Success and failure

Check `result.status` on the client to tell success and failure apart.

| Submitted title      | Result from `renameTodo`                                                        |
| -------------------- | ------------------------------------------------------------------------------- |
| `"  Buy oat milk  "` | `{ status: "success", data: { title: "Buy oat milk" } }`                        |
| `"   "`              | `{ status: "error", issues: [{ path: ["title"], message: "Enter a title." }] }` |

| Call                                    | Result                                                                 |
| --------------------------------------- | ---------------------------------------------------------------------- |
| `ok(data)`                              | `{ status: "success", data }`. `data` keeps its type on the client.    |
| `fail.root("Todo unavailable.")`        | An error for the whole form, with an empty path.                       |
| `fail.fields({ title: ["Too short"] })` | Errors for specific fields. Pass root messages as a second argument.   |
| `fail.fromSchema(error)`                | Copies every Zod message and its path, such as `["items", 2, "name"]`. |

A failure always contains at least one `{ path, message }`. An empty failure throws a `TypeError`.
Show errors without a matching field in a form summary.

#### 5.2 What reaches the client

Everything you return is sent to the browser. Return only messages and data the user may see.
`fail.fromSchema` keeps the paths and messages and drops the submitted values.
Let unexpected errors and redirects throw as usual.

### 6. Action callbacks

After the rename succeeds, show **Saved "Buy oat milk"** once.
If your form already uses React's [`useActionState`](https://react.dev/reference/react/useActionState), wrap the Server Action with `withCallbacks`.
The callback runs when the action returns, even if the form has since closed.

```tsx
// app/todos/rename-with-notice.tsx
"use client";

import { withCallbacks } from "nextjs-plus/client";
import { useActionState } from "react";
import { renameTodo } from "./actions";
import { fields } from "./rename-schema";

type Props = { id: string; title: string; notify: (message: string) => void };

export function useRenameTodo(id: string, notify: (message: string) => void) {
  // 🧩 Run one callback when the Server Action returns
  const save = withCallbacks(renameTodo.bind(null, id), {
    // 💡 Choose the notification for each outcome
    onSuccess: ({ title }) => notify(`Saved "${title}"`),
    onError: ({ issues }) => notify(issues[0].message),
  });
  return useActionState(save, null);
}

// 💡 Show the latest saved title in the editor
export function RenameWithNotice({ id, title, notify }: Props) {
  const [result, action, pending] = useRenameTodo(id, notify);
  const savedTitle = result?.status === "success" ? result.data.title : title;

  return (
    <form action={action}>
      <label>
        Title <input name={fields.title} defaultValue={savedTitle} />
      </label>
      <button disabled={pending}>Save</button>
    </form>
  );
}
```

Pass your app's `notify` function from a parent Client Component.
To keep the draft after an error and show validation messages next to the input, use [`useActionForm`](#7-action-forms).

#### 6.1 Callback timing

| The action…        | Runs                                              |
| ------------------ | ------------------------------------------------- |
| returns `ok(data)` | `onSuccess(data)`                                 |
| returns `fail…`    | `onError(result)`, with the full list of `issues` |
| throws             | Neither. The error is passed on.                  |

Both callbacks are optional. Rerenders never run them.
The wrapped action waits for the callback and returns the original result.
If a callback throws, the wrapped action throws too, even though the server may have saved the change.

#### 6.2 Native submission

Callbacks need JavaScript. If the form must also work before JavaScript loads, see [Action forms: native submission](#73-native-submission).

### 7. Action forms

Clear the title and leave the field. The message "Enter a title." appears under the input.
Type **Buy oat milk** and the error disappears. Select **Save** to submit the new title to [`renameTodo`](#5-action-results).

`useActionForm` manages the submission and validation state.
It accepts `onSuccess` and `onError` directly, so you can pass the Server Action without wrapping it in `withCallbacks`.

```tsx
// app/todos/rename-form.tsx
"use client";

import { useActionForm } from "nextjs-plus/client";
import { renameTodo } from "./actions";
import { renameSchema } from "./rename-schema";

type Props = { id: string; title: string; notify: (message: string) => void };

export function RenameForm({ id, title, notify }: Props) {
  // 💡 Bind the current todo ID to the Server Action
  const save = renameTodo.bind(null, id);

  // 🧩 Validate the form before calling the action
  const form = useActionForm(renameSchema, save, {
    // 💡 Show a notice after a successful rename
    onSuccess: ({ title }) => notify(`Saved "${title}"`),
  });

  return (
    <form {...form.props}>
      <label>
        Title
        {/* 🧩 Connect the input to its error message */}
        <input {...form.fieldProps("title")} defaultValue={form.saved?.title ?? title} />
      </label>
      <p id={form.errorId("title")} aria-live="polite">
        {form.fieldErrors("title").join(" ")}
      </p>
      {/* 🧩 Show errors that apply to the whole form */}
      <p role="alert">{form.rootErrors.join(" ")}</p>
      <button disabled={form.isPending}>{form.isPending ? "Saving…" : "Save"}</button>
      <button type="reset">Reset</button>
    </form>
  );
}
```

The server receives the original `FormData`. Always validate the submission and check access in the Server Action.

#### 7.1 Validation and messages

`form.props` turns off the browser's own validation popups, so your Zod messages are the only ones users see.

Errors appear when the user leaves a field, and for all fields on submit.
While an error is visible, it updates as the user types.
If validation fails, nothing is sent to the server.

| API                        | What it does                                                                             |
| -------------------------- | ---------------------------------------------------------------------------------------- |
| `props`                    | Spread on `<form>`. Sets the action, event handlers, and `noValidate`.                   |
| `fields`                   | Typed [field names](#4-form-data) for the `name` attribute.                              |
| `fieldProps(name, props?)` | Sets `name`, `aria-invalid`, and `aria-describedby`. Merges your own `aria-describedby`. |
| `errorId(name)`            | The ID for the field's error element.                                                    |
| `fieldError(name)`         | The first visible error, or `undefined`.                                                 |
| `fieldErrors(name)`        | All visible errors for the field.                                                        |
| `rootErrors`               | Errors for the whole form, and errors for fields the schema doesn't know.                |

Server errors for a field stay until the user edits that field.
For number fields, pass the same [`locale` and `nativeNumbers`](#43-options) here and on the server.

#### 7.2 Submission and reset

`form.isPending` is `true` while the action runs. Extra submits during that time are ignored.

| Property      | Holds                                                  |
| ------------- | ------------------------------------------------------ |
| `form.result` | The result of the current submission, or `null`.       |
| `form.saved`  | The data from the last `ok(data)`. Starts `undefined`. |

If a save fails, the user's input stays in the form.
After a successful save, `form.saved?.title ?? title` makes **Buy oat milk** the new default.
**Reset** now restores that title. For a creation form, keep the defaults empty.

If the editor can switch between records, give it a `key` such as `key={todo.id}`.
See the [todo app's form](examples/todo-app/app/todos/todo-form.tsx) for an editor that also handles labels and estimated hours.

`form.reset()` or a reset button clears messages but doesn't cancel a save that is already running.

#### 7.3 Native submission

Client validation, callbacks, and draft retention require JavaScript.
A form in the initial HTML can still post directly to the Server Action, as on the [workspace](examples/todo-app/app/workspace/page.tsx) and [new todo](examples/todo-app/app/todos/new/page.tsx) pages.
In that case, the server's response replaces the page, so return any values the form should show again.

### 8. Cache helpers

After you rename **Buy milk**, both the todo page and the home list should show **Buy oat milk**.
Give each cached result a tag. After the write, use the same tags to tell Next.js which results to refresh.

Import the helpers from `nextjs-plus/server` on the server.
To use `"use cache"`, enable [Cache Components](https://nextjs.org/docs/app/api-reference/config/next-config-js/cacheComponents) in `next.config.ts`.

#### 8.1 Define tags

Use `tag()` for a fixed tag and `tag(fn)` when the tag depends on arguments.
Include the workspace ID so that renaming a todo in one workspace leaves other workspaces alone.

```ts
// app/todos/tags.ts
import { defineCacheTags, tag } from "nextjs-plus/server";
import type { z } from "zod";
import type { label } from "./filters";

// 💡 Reuse the labels from the list filters
export type Label = z.infer<typeof label>;

// 🧩 Give each todo and list a tag within its workspace
export const tags = defineCacheTags({
  examples: tag(),
  list: tag((workspaceId: string, label: Label) => [workspaceId, label]),
  todo: tag((workspaceId: string, id: string) => [workspaceId, id]),
});

tags.examples; // "examples"
tags.todo("w1", "42"); // "todo:w1:42"
tags.list("w1", "home"); // "list:w1:home"
```

- Tag names may use letters, digits, `-`, and `_`.
- The function returns a string, a number, or a list of them. Each part is encoded separately. For example, `tags.todo("a:b", "c")` returns `"todo:a%3Ab:c"`.
- A tag can be at most 256 characters long. For long values, use a short ID or a hash.
- Tags aren't secret. Keep private data out of them.

#### 8.2 Check access before a cached read

On a cache hit, Next.js skips the function body, including any access checks inside it.
`gated(guard, query)` runs the guard on every call. The guard gets the query arguments and must throw to deny access.

In the [workspace store](examples/todo-app/app/workspace/store.ts), `getWorkspace` checks the current session and `loadTodos` reads the viewer's todos.
Keep both cached functions private so callers go through the access check.

```ts
// app/workspace/store.ts
import { notFound } from "next/navigation";
import { cacheTags, gated } from "nextjs-plus/server";
import { tags, type Label } from "../todos/tags";

// 💡 Check the workspace and viewer against the session
async function requireAccess(workspaceId: string, viewerId: string) {
  const workspace = await getWorkspace();
  if (workspace?.id !== workspaceId || workspace.userId !== viewerId) notFound();
}

async function readTodo(workspaceId: string, viewerId: string, id: string) {
  "use cache";
  // 🧩 Tag this todo so a rename can refresh it
  cacheTags(tags.todo(workspaceId, id));
  const todos = await loadTodos(workspaceId, viewerId);
  return todos.find((todo) => todo.id === id);
}

async function readList(workspaceId: string, viewerId: string, label: Label) {
  "use cache";
  // 🧩 Tag the list separately for each label
  cacheTags(tags.list(workspaceId, label));
  const todos = await loadTodos(workspaceId, viewerId);
  return todos.filter((todo) => todo.label === label);
}

// 🧩 Check access on every call, including cache hits
export const queries = {
  todo: gated(requireAccess, readTodo),
  list: gated(requireAccess, readList),
};
```

Call `queries.todo` and `queries.list` outside any `"use cache"` function so the guard always runs.
Pass IDs as strings or numbers. Include the viewer ID in the arguments when viewers see different data.
For a list that shows both labels, [tag it with both list tags](examples/todo-app/app/workspace/store.ts).

#### 8.3 Refresh related views

The [Server Action](#5-action-results) calls `refreshTodo` after it saves the title.
Renaming todo `42` in the home list of workspace `w1` invalidates `todo:w1:42` and `list:w1:home`. The next read of either view waits for fresh data.

```ts
// app/todos/refresh.ts
import { updateTags } from "nextjs-plus/server";
import { tags, type Label } from "./tags";

// 💡 Call this after saving the new title
export function refreshTodo(workspaceId: string, todo: { id: string; label: Label }) {
  // 🧩 Invalidate both tags in one call
  updateTags(tags.todo(workspaceId, todo.id), tags.list(workspaceId, todo.label));
}
```

If an edit moves the todo between lists, [refresh the old list too](examples/todo-app/app/todos/actions.ts).

| Call                                          | What it does                                                                                                                                                                                                                                   |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `cacheTags(...tags)`                          | Tags the current cached result. Wraps [`cacheTag`](https://nextjs.org/docs/app/api-reference/functions/cacheTag).                                                                                                                              |
| `updateTags(...tags)`                         | The next read waits for fresh data. Wraps [`updateTag`](https://nextjs.org/docs/app/api-reference/functions/updateTag).                                                                                                                        |
| `revalidateTags({ profile: "max" }, ...tags)` | The next read may get old data while Next.js refreshes it. Wraps [`revalidateTag`](https://nextjs.org/docs/app/api-reference/functions/revalidateTag). Use it in [Route Handlers](https://nextjs.org/docs/app/getting-started/route-handlers). |

All three accept only tags from `defineCacheTags`, not plain strings.
They skip `false`, `null`, `undefined`, `""`, and `0`, and remove duplicates.
`cacheTags` accepts at most 128 tags per call. For larger lists, tag the whole collection instead.

## Development

With Node.js 26 and npm, run the [todo app](examples/todo-app/app/todos) from the repository root.

```sh
npm ci
npm run e2e:prepare
npm run dev -w examples/todo-app
```

Then open the [filtered list](http://localhost:3000/todos?status=open&page=2&labels=home&labels=work).
Choose **New workspace** to get your own copy of the list, where you can add, edit, complete, and delete todos.
Workspaces live in server memory for one hour or until the server restarts.

After changing the library, run `npm run e2e:prepare` again.
The [contributor guide](CONTRIBUTING.md) covers tests, supported versions, and releases.

## Roadmap

| Planned                 | Purpose                                                                                    |
| ----------------------- | ------------------------------------------------------------------------------------------ |
| Form error fixes        | Return the same errors on the server as in the browser, and keep custom number messages.   |
| Exported types          | Name action results, failures, and cache tags in your own functions.                       |
| Form actions            | Parse and validate the form before your Server Action code runs.                           |
| Combined route parsing  | Read path and search parameters with one call.                                             |
| Client path parameters  | Read validated path parameters in a Client Component.                                      |
| Form feedback           | Focus the first invalid field, link to errors from a summary, and choose when to validate. |
| Native GET search       | Search and filter without JavaScript.                                                      |
| Multiple submit intents | Apply different validation rules to buttons such as **Save draft** and **Publish**.        |
| Pagination              | Redirect to the last page when the current page no longer exists.                          |
| Postgres errors         | Turn database constraint errors into field errors.                                         |
| Partial edits           | Tell an unchecked box from a field that the form left out.                                 |
| Concurrent edits        | Keep the user's draft when someone else has saved a newer version.                         |
| ESLint plugin           | Flag missing cache tags and exported queries without a guard.                              |

## Design principles

We test each public API in the [todo app](examples/todo-app/app).

- Build for JavaScript, but keep a no-JavaScript fallback when it is cheap and doesn't change the API.
- Each helper solves a common App Router or React problem and imports only what it needs.
- TypeScript infers types from your code. Filters, forms, and Server Actions can share Zod fields.
- You can always skip a helper and use `searchParams`, `useActionState`, or `"use cache"` directly.
- Unit tests cover behavior, type tests cover inference, and Playwright tests run the packaged library in Next.js.
