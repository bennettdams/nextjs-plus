# nextjs-plus

Type-safe helpers for everyday Next.js App Router tasks: URL filters, links, forms, Server Actions, and cache tags.

Write your Zod schemas once and share them between the browser and the server.
The helpers can be used together, but each works on its own, so you can adopt one at a time.

## TL;DR

Find **Buy milk** in a filtered list, rename it to **Buy oat milk**, and show the new title on the list and the detail page.

🧩 marks helpers from **nextjs-plus**. 💡 marks code you write for your app.

1. **[Search params](#1-search-params)** · `nextjs-plus`

   🧩 Describe each query value once with `param`, so your code gets a page number and a list of labels instead of raw text.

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

   🧩 Describe a route once, so TypeScript flags a link to a page that doesn't exist and an invalid ID shows the not-found page.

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

   🧩 Show pending URL filters immediately and reuse the same filter values across renders while the query stays the same.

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

4. **[Server Actions](#4-server-actions)** · `nextjs-plus` · `nextjs-plus/client`

   🧩 Return a typed success or failure from a Server Action, so the browser can show the right message for each outcome.

   💡 Add a **Complete** button that marks **Buy milk** as done and shows a notification.

   ```ts
   // complete.ts
   "use server";

   export async function completeTodo(id: string) {
     // 💡 Check ownership and mark the todo as done
     const todo = await markAsDone(id);

     // 🧩 Return an expected error or the completed todo's title
     if (!todo) return fail.root("Todo unavailable.");
     return ok({ title: todo.title });
   }
   ```

   ```tsx
   // complete-button.tsx
   "use client";

   export function CompleteButton({ id }: { id: string }) {
     // 🧩 Run a callback when the action returns
     const complete = withCallbacks(completeTodo, {
       // 💡 Show a notification for either outcome
       onSuccess: ({ title }) => toast.success(`Completed ${title}`),
       onError: ({ issues }) => toast.error(issues[0].message),
     });

     // 💡 Complete this todo with one click
     return (
       <button type="button" onClick={() => complete(id)}>
         Complete
       </button>
     );
   }
   ```

5. **[Forms](#5-forms)** · `nextjs-plus` · `nextjs-plus/server` · `nextjs-plus/client`

   🧩 Use a Server Action with a form. Check the same schema in the browser and on the server, and keep edits in React state when validation fails or the action returns an error.

   💡 Rename **Buy milk** to **Buy oat milk**, show errors below the input, and disable **Save** while the request is pending.

   ```ts
   // rename-schema.ts
   // 💡 Check the todo ID and trim the title
   export const renameSchema = z.object({
     id: z.string().regex(/^\d+$/, "Invalid todo ID."),
     title: z.string().trim().min(1, "Enter a title."),
   });
   ```

   ```ts
   // actions.ts
   "use server";

   // 🧩 Check workspace access before validating the submitted fields
   export const renameTodo = defineFormAction(
     renameSchema,
     { guard: requireWorkspace },
     async ({ data, guard, fail }) => {
       // 💡 Check ownership, save the title, and refresh both views
       const saved = await saveTitle(guard, data);

       // 🧩 Return an error or the saved title
       if (!saved) return fail.root("Todo unavailable.");
       return ok({ title: saved.title });
     },
   );
   ```

   ```tsx
   // rename-form.tsx
   "use client";

   export function RenameForm({ id, title }: z.input<typeof renameSchema>) {
     // 🧩 Check the schema in the browser before calling the Server Action
     const form = useActionForm(renameSchema, renameTodo, {
       initialValues: { id, title },
       onSuccess: (saved, form) => {
         // 🧩 Show the saved title
         form.reset({ id, title: saved.title });
         // 💡 Confirm the rename
         toast.success(`Saved ${saved.title}`);
       },
     });

     return (
       <form {...form.props}>
         {/* 🧩 Bind the title to the draft */}
         <label>
           Title
           <input {...form.fieldProps("title")} />
         </label>
         <p id={form.errorId("title")}>{form.fieldError("title")}</p>
         <p role="alert">{form.rootErrors.join(" ")}</p>
         <button disabled={form.isPending}>{form.isPending ? "Saving…" : "Save"}</button>
       </form>
     );
   }
   ```

6. **[Cache helpers](#6-cache-helpers)** · `nextjs-plus/server`

   🧩 Use typed tags to refresh related data and `guarded` to check access on every read, including cache hits.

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
     const affected: CacheTag[] = [
       tags.todo(workspaceId, todo.id),
       tags.list(workspaceId, todo.label),
     ];
     updateTags(...affected);
   }
   ```

7. **[FormData](#7-formdata)** · `nextjs-plus`

   🧩 Use `formFields` for typed HTML names and `parseFormData` to validate a browser submission against a flat Zod schema.

   💡 Read the same rename from a request that sends the ID and title as text.

   ```ts
   // 🧩 Get the field names from the shared schema
   const fields = formFields(renameSchema);

   // 💡 Send the new title for todo 42
   const body = new FormData();
   body.set(fields.id, "42");
   body.set(fields.title, "  Buy oat milk  ");

   // 🧩 Trim and validate the title
   const result = parseFormData(renameSchema, body);
   if (result.success) console.log(result.data.title); // "Buy oat milk"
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
  4. [Server Actions](#4-server-actions)
  5. [Forms](#5-forms)
  6. [Cache helpers](#6-cache-helpers)
  7. [FormData](#7-formdata)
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

| Import               | Use it in                                             | Helpers                                                                              |
| -------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `nextjs-plus`        | Server and client code                                | Search params, typed routes, `numberText`, [FormData](#7-formdata), `ok`, and `fail` |
| `nextjs-plus/server` | Server Components, Server Actions, and Route Handlers | `defineFormAction` and cache helpers                                                 |
| `nextjs-plus/client` | Client Components                                     | URL state, `withCallbacks`, and `useActionForm`                                      |

Each helper has one import path. A Server Action that validates a form imports `defineFormAction` from `nextjs-plus/server` and `ok` from `nextjs-plus`.
If a Client Component imports `nextjs-plus/server`, the build fails. This keeps server code out of the browser.

The [todo app](examples/todo-app/app/todos/actions.ts) uses named imports. All three entry points also support namespace imports.
For example, use `import * as np from "nextjs-plus"` in [`renameTodo`](#5-forms) to call `np.ok`.
Import React hooks by name so ESLint can check the Rules of Hooks.

The examples simplify the [todo app](#development) to focus on renaming a todo. The app uses UUIDs where the examples use `42`.

## Features

### 1. Search params

Open `/todos?page=2&labels=home&labels=work`. The URL contains the string `"2"` and two values for `labels`.
The list needs a number and an array. Without a shared definition, the page and each filter control would convert and check that text on their own.
Define the rules once so they all agree.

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

| API                                 | What it does                                                                                                                       |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `filters.parse(input, options?)`    | Turns the query into typed values. Accepts a `URLSearchParams` or a page's `searchParams`. Returns a promise only if you pass one. |
| `filters.serialize(values)`         | Turns typed values back into a `URLSearchParams`. Leaves out defaults to keep links short, and ignores unknown keys.               |
| `filters.keys`                      | The parameter names. Use `filters.keys.page` as the `name` of an input, so TypeScript flags the input if you rename the parameter. |
| `filters.defaults`                  | `{ page: 1, labels: null, q: null }`. Use it to check whether a filter has changed, without repeating the defaults.                |
| `InferSearchParams<typeof filters>` | The type of the parsed values, for example for a component's props. Fields with a default are never `null`.                        |

In a Server Component, use `await filters.parse(props.searchParams)`.
In a Client Component, use `filters.parse(useSearchParams())`, or [update the URL with the hook](#3-client-url-state).

#### 1.2 Defaults and errors

People edit URLs and open old links. A bad value shouldn't break the page.
By default, missing, empty, and invalid values fall back to the default, or to `null` if there is none.
If you want to handle bad values yourself, pass `onInvalid: "throw"`.

`serialize` always throws for an invalid value, because a bad link comes from a bug in your code.
Defaults are checked against the schema when you define the field, so you find a wrong default as soon as the file loads.

| Call                                                   | Result                                       |
| ------------------------------------------------------ | -------------------------------------------- |
| `filters.parse({ page: "0" })`                         | `page` falls back to `1`.                    |
| `filters.parse({ page: "0" }, { onInvalid: "throw" })` | Throws a `ZodError` listing every bad field. |
| `filters.serialize({ page: 0 })`                       | Throws a `ZodError` for `page`.              |
| `filters.serialize({ page: null })`                    | Removes `page`. The next read returns `1`.   |

#### 1.3 Field types

Use `param` for both search and [path parameters](#22-path-parameters).
Each field takes an optional Zod schema. `param.list` needs a schema for its items.

| Field                    | Accepts in the URL                                                        | Use it for                                                                                                                             |
| ------------------------ | ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `param.string(schema?)`  | Any text. Keeps spaces and leading zeros.                                 | Search text and IDs. The ID `007` doesn't turn into `7`.                                                                               |
| `param.number(schema?)`  | Plain decimals such as `-1.5`. Not `+1`, `1e2`, or values with spaces.    | Page numbers and amounts.                                                                                                              |
| `param.boolean(schema?)` | Only `true` and `false`.                                                  | On and off settings, such as `compact=true`.                                                                                           |
| `param.date(schema?)`    | ISO timestamps with a time zone, such as `2026-01-31T09:00Z`. Writes UTC. | Points in time. The time zone makes the browser and the server read the same moment.                                                   |
| `param.list(item)`       | Repeated keys, such as `labels=home&labels=work`. Keeps order.            | Filters with several choices. Next.js gives you a string for one label and an array for two. `param.list` gives you an array for both. |

Scalar fields use the first value if a key appears more than once.
The helpers convert the text before Zod sees it, so write `z.number()` and not `z.coerce.number()`.
Zod's own conversion can surprise you. `z.coerce.boolean()` reads the text `"false"` as `true`, and `z.coerce.number()` reads empty text as `0`.
If you pass a `z.coerce` schema, the rules in the table still apply.

Schemas must be synchronous. Unions, pipes, and transforms aren't supported.
Every read and every write runs the schema again, so a schema that keeps changing the value would also keep changing the link.
A schema can rewrite text, for example with `.trim()`, `.toLowerCase()`, or `.normalize()`, if a second run changes nothing. It can't rewrite numbers or dates.

If TypeScript asks for a type on a field that you export, for example because your project generates declaration files, use `ParamField`.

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
TypeScript checks each path against the routes Next.js generates and flags missing parameters such as `todoId`. You find a broken link before your users do.

Next.js passes any text from the URL to your page, even `/todos/abc`.
Add `params` to validate the ID in links and incoming requests. An invalid ID then shows the not-found page and never reaches your database.
Here the ID is a string of digits, so `"42"` stays a string.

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

`href` adds only the filters you pass, so a link never picks up a filter by accident.
For a route with path parameters, pass the current filters as the second argument.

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

| Call                                                       | What it does                                                                                                                                   |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `routes.todos.href(search?)`                               | Returns a link to the list with the filters you pass.                                                                                          |
| `routes.todo.href(params, search?)`                        | Fills in the path parameters and adds the query. Encodes the values, so a `/` or `?` in an ID can't break the link.                            |
| `await routes.todo.parseParams(props)`                     | Reads the ID in a page and shows the not-found page if it's invalid.                                                                           |
| `await routes.todoApi.parseParams(request, context)`       | Reads the ID in a Route Handler and returns status 404 if it's invalid.                                                                        |
| `await routes.todo.parseSearchParams(props)`               | Reads the filters in a [page](examples/todo-app/app/todos/%5BtodoId%5D/page.tsx) and [removes invalid ones](#23-invalid-filters) from the URL. |
| `await routes.todoApi.parseSearchParams(request, context)` | Does the same in a [Route Handler](examples/todo-app/app/api/todos/%5BtodoId%5D/route.ts).                                                     |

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
- With a numeric ID, `/todos/42` and `/todos/042` open the same page. `href` always writes `/todos/42`. If search engines index the page, they can list both addresses. Use the link from `href` as the [canonical URL](https://nextjs.org/docs/app/api-reference/functions/generate-metadata#alternates).
- For a catch-all such as `[...path]`, the field checks each segment. Only `[[...parts]]` allows omission. Defaults and `param.list()` apply only to search parameters.
- By default, `parseParams` calls `notFound()` for an invalid path value. To send your own error response, pass `{ onInvalid: "throw" }` as the last argument and catch the `ZodError`. `href` always throws a `ZodError` for an invalid value in a declared field.
- In a Route Handler, `notFound()` returns status 404. If a page calls `parseParams` inside `<Suspense>`, the user sees the not-found page, but the status stays 200 because Next.js has already started the response.

You can leave out `params` if you only need links. `href` then accepts any string or number for each segment.
There is no `parseParams` in that case, so read the values from Next.js and check them yourself. These examples omit `params`.

| Template                | Argument                      | Path                |
| ----------------------- | ----------------------------- | ------------------- |
| `/todos/[todoId]`       | `{ todoId: "a/b" }`           | `/todos/a%2Fb`      |
| `/files/[...path]`      | `{ path: ["home", "notes"] }` | `/files/home/notes` |
| `/archive/[[...parts]]` | `{}` or nothing               | `/archive`          |

Pass the original values and don't encode them first, because `href` does that for you.
Empty segments, `.`, and `..` would lead to a different page. They throw a `TypeError`, or a `ZodError` if you supply `params`.

After you add or rename a page or Route Handler, [regenerate the route types](#requirements).
If another app serves a path on your domain, Next.js doesn't know that path and TypeScript rejects it.
Use `route("/legacy/[id]", { typedRoutes: false })` to turn off the check for that route. You still get encoded links.

Some Next.js versions (16.0.10, 16.0.11, 16.1.7, 16.2.12, 16.3.8) return HTTP 500 for page IDs that contain `%`.
If your IDs can contain `%`, use a version that passes the [route tests](e2e/tests/routes.spec.ts), such as 16.4.6 or 16.5.2.

#### 2.3 Invalid filters

By default, `parseSearchParams` redirects to a URL without the invalid values. The address then matches what the page shows.
Use `onInvalid` to change how the route handles invalid values.

| `onInvalid`            | Result for `/todos/42?page=0&labels=home`                           | Use it when                                                                                             |
| ---------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `"redirect"` (default) | Redirects to `/todos/42?labels=home`.                               | The URL should match what the user sees.                                                                |
| `"fallback"`           | Keeps the URL and returns `{ page: 1, labels: ["home"], q: null }`. | You read the filters inside `<Suspense>`, where a redirect can come after the page has started to load. |
| `"throw"`              | Throws a `ZodError` for `page`.                                     | You handle the error yourself, for example with status 400 in an API.                                   |

In a custom `.refine()` check, return `false` instead of throwing. An error that you throw doesn't say which value is invalid, so the redirect can't remove it.

### 3. Client URL state

Back on the list, select **Home** to see only home todos.
With `useSearchParams` and `router.push`, the **Home** button would look unselected until the server responds.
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
With the same definition, the hook reuses the `values` object across renders until the query changes.
This includes pending edits, so a local render won't restart an effect that depends on `values`.

#### 3.1 Updates and history

| Return value           | What it does                                                                                                                      |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `values`               | The current filters, including changes the server hasn't seen yet. Use them to show what the user selected.                       |
| `isPending`            | `true` until the server responds. Use it to show that the visible results are still the old ones.                                 |
| `set(patch, options?)` | Changes the given fields and keeps the others. `null` removes a field. Invalid values throw.                                      |
| `reset(options?)`      | Removes all declared filters, for example for a **Reset filters** button.                                                         |
| `cancelPending()`      | Drops changes that haven't been sent yet. You need it for [links that ask for confirmation](#33-links-that-ask-for-confirmation). |

Set options on the hook or override them for one update.

| Option        | Default                                                             | Alternative                                                                                                  |
| ------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `navigation`  | `"server"` loads fresh results.                                     | `"shallow"` changes only the URL. Use it for display settings that need no new data, such as a compact view. |
| `history`     | `"replace"` updates the current entry, so **Back** leaves the list. | `"push"` adds a new entry, so **Back** restores the previous filters.                                        |
| `unknownKeys` | `"keep"` keeps other query parameters, such as `utm_source`.        | `"drop"` removes them.                                                                                       |
| `debounceMs`  | `0` sends the request immediately.                                  | A delay in milliseconds, so typing a word sends one request and not one per letter. Only `set` accepts it.   |

Your app may store its own data in `history.state`, for example the selected row. A shallow update with `history: "replace"` clears that data.
To keep it, pass `selectHistoryState(state)` as an option and return the fields you still need.

#### 3.2 Debounced search

Type `milk` in the [search input](examples/todo-app/app/todos/status-filter.tsx) to find **Buy milk**.
The input shows every keystroke. The hook waits 300 ms after the last keystroke before it requests new results.
Each search also removes `page`, because the new results may not have a page 2.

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

**Back**, **Forward**, and normal links cancel pending changes, so a delayed search can't pull the user back after they leave the list.

Some links first ask a question such as "Discard changes?". If the user decides to stay, the pending search should still run.
Add `data-search-params="manual"` to such a link, so a click on it doesn't cancel anything.
Then call `cancelPending()` yourself once the user confirms.

### 4. Server Actions

In production, Next.js hides the message of an error that a Server Action throws. The user can't see what went wrong.
For problems you expect, such as a missing todo, return the message with `fail` instead. Return `ok` when the action succeeds.
TypeScript then knows what the browser receives in both cases. Add `withCallbacks` when you want to react to that result in the browser.

For example, the **Complete** button only needs the ID of **Buy milk**.
The [title editor](#5-forms) also needs to validate user input and show field errors.

#### 4.1 Success and failure

`completeTodo` checks that the current user owns the todo. It returns the title so the button can show **Completed Buy milk**.

```ts
// app/todos/complete.ts
"use server";

import { fail, ok, type ActionFailure, type ActionResult } from "nextjs-plus";
import { getWorkspace } from "../workspace/store";
import { refreshTodo } from "./refresh";

// 💡 Mark the selected todo as done
export async function completeTodo(id: string): Promise<ActionResult<{ title: string }>> {
  const todo = await markAsDone(id);

  // 🧩 Return the title or an error the button can display
  if (!todo) return unavailable();
  return ok({ title: todo.title });
}

// 🧩 Use the same error for missing and inaccessible todos
function unavailable(): ActionFailure {
  return fail.root("Todo unavailable.");
}

// 💡 Check ownership before changing the status
async function markAsDone(id: string) {
  const workspace = await getWorkspace();
  if (!workspace) return;

  const todo = workspace.todos.find((item) => item.id === id && item.authorId === workspace.userId);
  if (!todo) return;

  // 💡 Refresh the detail page and list after the change
  todo.status = "done";
  refreshTodo(workspace.id, todo);
  return todo;
}
```

You don't have to write the return type, because TypeScript can infer it. For explicit return types, use `ActionResult<T>` for either outcome and `ActionFailure` for a function that always returns an error.
Check `result.status` to distinguish `"success"` from `"error"`.
`ok`, `fail`, and both types work in server and client code. A Client Component can return `fail.fromSchema(error)` from its own check and handle it like a server result.

| Call                                    | Result                                                                                                                                                  |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ok(data)`                              | `{ status: "success", data }`. `data` keeps its type on the client, so `title` is a `string` there too.                                                 |
| `fail.root("Todo unavailable.")`        | An error for the whole form, with an empty path. Use it when no single field is wrong.                                                                  |
| `fail.fields({ title: ["Too short"] })` | Errors that the form can show next to a field. Pass root messages as a second argument.                                                                 |
| `fail.fromSchema(error)`                | Copies every Zod message and its path, such as `["items", 2, "name"]`. Use it when you validate with Zod yourself. `defineFormAction` calls it for you. |

A failure always contains at least one `{ path, message }`, so you can read `issues[0]` without a check. An empty failure throws a `TypeError`.
Show errors without a matching field in a form summary, so the user doesn't miss them. `useActionForm` collects them in [`rootErrors`](#54-validation-and-messages).

Everything you return goes to the browser. Return only messages and data the user may see.
`fail.fromSchema` keeps the paths and messages and drops the submitted values.
Let unexpected errors and redirects throw as usual, so your error page and Next.js can handle them.

#### 4.2 Client callbacks

Wrap the action with `withCallbacks` to show a notification when it returns.
Without it, you check `result.status` after every call, or watch the result in an effect.
The examples use `toast` for your app's notification functions.

```tsx
// app/todos/complete-button.tsx
"use client";

import { withCallbacks } from "nextjs-plus/client";
import { completeTodo } from "./complete";
import { toast } from "./toast";

export function CompleteButton({ id }: { id: string }) {
  // 🧩 Keep the action's parameters and result type
  const complete = withCallbacks(completeTodo, {
    // 💡 Show the completed title or the first error
    onSuccess: ({ title }) => toast.success(`Completed ${title}`),
    onError: ({ issues }) => toast.error(issues[0].message),
  });

  // 💡 Complete this todo with one click
  return (
    <button type="button" onClick={() => complete(id)}>
      Complete
    </button>
  );
}
```

| The action…        | Runs                                              |
| ------------------ | ------------------------------------------------- |
| returns `ok(data)` | `onSuccess(data)`                                 |
| returns `fail…`    | `onError(result)`, with the full list of `issues` |
| throws             | Neither. The error is passed on.                  |

Both callbacks are optional. Rerenders never run them, so the user sees each notification once.
The wrapped action waits for the callback and returns the original result.
If a callback throws, the wrapped action throws too. The server may still have saved the change, so don't report a failed save in that case.

You can also pass a wrapped action to React's [`useActionState`](https://react.dev/reference/react/useActionState) if the action accepts the previous state.
The [todo list buttons](examples/todo-app/app/todos/todo-buttons.tsx) use this pattern.
For [Forms](#5-forms), pass callbacks directly to `useActionForm`.

### 5. Forms

Use `useActionForm` to keep the draft in React state and `defineFormAction` to validate and save it on the server.

Start with the title editor for **Buy milk**.
Share one schema between the editor and the Server Action. The ID matches the [route parameter](#22-path-parameters) `"42"`. The title must contain text after trimming.

```ts
// app/todos/rename-schema.ts
import { z } from "zod";

// 💡 Check the todo ID and trim the title
export const renameSchema = z.object({
  id: z.string().regex(/^\d+$/, "Invalid todo ID."),
  title: z.string().trim().min(1, "Enter a title."),
});
```

Both helpers use the same synchronous schema.

1. When the user submits, `useActionForm` checks it in the browser. If a value is invalid, the user sees the error immediately and the Server Action isn't called.
2. If the browser check passes, `defineFormAction` checks the original draft again on the server. It returns any Zod errors to the form, so you only write the code that saves valid data.

`useActionForm` also accepts `onSuccess` and `onError` directly, so you can skip `withCallbacks`.

#### 5.1 Validate and save on the server

Anyone can send a request to a Server Action without using your form.
The exported action takes one argument, such as `renameTodo({ id: "42", title: "Buy oat milk" })`.
The guard checks workspace access first. The handler receives the workspace, the trimmed title, and the todo ID.

```ts
// app/todos/actions.ts
"use server";

import { fail, ok } from "nextjs-plus";
import { defineFormAction } from "nextjs-plus/server";
import type { z } from "zod";
import { getWorkspace } from "../workspace/store";
import { refreshTodo } from "./refresh";
import { renameSchema } from "./rename-schema";

// 💡 Read the workspace from the current session
async function requireWorkspace() {
  return (await getWorkspace()) ?? fail.root("Open a workspace first.");
}

// 🧩 Check workspace access before validating the submitted fields
export const renameTodo = defineFormAction(
  renameSchema,
  { guard: requireWorkspace },
  async ({ data, guard, fail }) => {
    // 💡 Check ownership and save the trimmed title
    const saved = await saveTitle(guard, data);

    // 🧩 Return the result to the editor
    if (!saved) return fail.root("Todo unavailable.");
    return ok({ title: saved.title });
  },
);

// 💡 Find the todo in the current user's workspace
async function saveTitle(
  workspace: NonNullable<Awaited<ReturnType<typeof getWorkspace>>>,
  { id, title }: z.output<typeof renameSchema>,
) {
  const todo = workspace.todos.find((item) => item.id === id && item.authorId === workspace.userId);
  if (!todo) return;

  todo.title = title;
  refreshTodo(workspace.id, todo);
  return { title: todo.title };
}
```

`saveTitle` checks ownership in the [example app's in-memory store](examples/todo-app/app/workspace/store.ts) and [refreshes both cached views](#63-refresh-related-views).
In your app, use your own session and database here.

#### 5.2 Connect the editor

Clear the title and leave the field. The message "Enter a title." appears under the input.
Type **Buy oat milk** and the error disappears. Select **Save** to submit the new title.

```tsx
// app/todos/rename-form.tsx
"use client";

import { useActionForm } from "nextjs-plus/client";
import type { z } from "zod";
import { renameTodo } from "./actions";
import { renameSchema } from "./rename-schema";
import { toast } from "./toast";

type Props = z.input<typeof renameSchema>;

export function RenameForm({ id, title }: Props) {
  // 🧩 Check the schema in the browser before calling the Server Action
  const form = useActionForm(renameSchema, renameTodo, {
    initialValues: { id, title },
    onSuccess: (saved, form) => {
      // 🧩 Show the trimmed title and use it for later resets
      form.reset({ id, title: saved.title });
      // 💡 Show a notice after a successful rename
      toast.success(`Saved ${saved.title}`);
    },
  });

  return (
    <form {...form.props}>
      <label>
        Title
        {/* 🧩 Connect the input to its error message */}
        <input {...form.fieldProps("title")} />
      </label>
      <p id={form.errorId("title")} aria-live="polite">
        {form.fieldErrors("title").join(" ")}
      </p>
      {/* 🧩 Show errors for the ID and the whole form */}
      <p role="alert">{form.rootErrors.join(" ")}</p>
      <button disabled={form.isPending}>{form.isPending ? "Saving…" : "Save"}</button>
      <button type="reset">Reset</button>
    </form>
  );
}
```

The hook reads `initialValues` once. The ID stays in the draft even though only the title has an input.
When switching todos, render `<RenameForm key={todo.id} {...todo} />` to start a new draft.

Refreshing the same todo leaves the draft alone, even if nobody has edited it. If someone else changed the title, saving the old draft could overwrite their change.
To reload the editor on every new server revision, use a key such as `key={todo.id + ":" + todo.version}`. Changing the key discards unsaved edits. If you need to preserve them, keep the ID as the key and check the version in the same database write that saves the title.

After hydration, the form keeps entered values when validation fails or the action returns a failure.
If the action throws, React can replace the form with an error boundary and discard the draft.

Keep the validation rules and message language stable while the user edits. Changing the schema leaves visible messages unchanged until the next validation.
To start over when the language changes, use `key={todo.id + ":" + locale}`. This discards unsaved edits too.

#### 5.3 Validation and access

Treat every value from the client as untrusted. Check ownership on the server, as `saveTitle` does above.
Read the user ID from the session on the server.

Pass the same schema to `defineFormAction` and `useActionForm`. If the two differ, the browser could accept a value that the server rejects.
TypeScript checks the field names and Zod input and output types.
For example, if the action expects a string for `title`, the hook rejects a schema with `title: z.number()`.
The server schema can declare additional optional fields.

TypeScript can't distinguish rules such as `z.string().min(1)` and `z.string().min(3)`. Sharing the schema keeps those rules in sync.
The check uses the inferred type of a `defineFormAction` action. For a handwritten Server Action, declare one parameter, as in `(draft: z.input<typeof renameSchema>)`, and validate the draft yourself.
`withCallbacks` keeps the check, but an explicit `Promise<…>` return type turns it off.

Use `defineFormAction(schema, handler)` for the defaults. To check access first, use `defineFormAction(schema, { guard }, handler)`.

The handler doesn't have to be `async`. It can return the result of `ok` or `fail` directly.

On each server call, `defineFormAction` calls `guard()` without arguments before validating the draft, even for malformed requests.
The guard can be synchronous or asynchronous. TypeScript infers the handler's `guard` from the value the guard returns.

- Return the signed-in user or workspace to use it in the handler. A guard that only checks access can return nothing on success.
- To deny access, throw, redirect, or return a failure such as `fail.root("Open a workspace first.")`. The action skips validation and the handler. Returning a boolean or `null` throws a `TypeError`.

The [todo actions](examples/todo-app/app/todos/actions.ts) use `guard: workspace` in the handler's parameter list to name the result `workspace`.
Keep checks that need a validated field, such as ownership of the submitted todo ID, in the handler.

Some problems only show up when you save, such as a title that another todo already uses.
Report them with the handler's `fail.fields`, so the message appears next to the field. TypeScript checks the keys against `renameSchema`.
For example, `fail.fields({ title: ["Taken"] })` works and `fail.fields({ titel: ["Taken"] })` fails to compile.
The standalone `fail.fields` doesn't know your schema, so it accepts any field name.
Use `fail.root` for problems that the user can't fix in a field, such as a missing todo.

#### 5.4 Validation and messages

`form.props` turns off the browser's validation popups, because they would appear instead of your own messages. The hook validates the draft with Zod and sends the original input to the action. If the schema converts hours into minutes, the browser sends `"2"` and the handler receives `120`.

Errors appear when the user leaves a field, and for all fields on submit.
While an error is visible, it updates as the user types.
If client validation fails on submit, the hook doesn't call the Server Action, so the user doesn't wait for a response that would only repeat the error.

After a failed submit, the hook focuses the first field on the page that the user can fix. It skips hidden, disabled, and read-only controls.
A server error leaves the focus alone if the user has edited the form or moved to another control during the save.
If no invalid field can take focus, the page scrolls to the first message in an element with an `errorId`. Errors for the whole form don't move the focus, so announce `rootErrors` with `role="alert"`.

| API                             | What it does                                                                                                                               |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `props`                         | Connects the form ref and its submit, reset, and input handlers. Sets `noValidate`.                                                        |
| `values`                        | The current draft, typed as `z.input<typeof schema>`.                                                                                      |
| `setValue(key, valueOrUpdater)` | Updates one top-level value. Return a new object or array when editing nested data.                                                        |
| `fieldProps(key, props?)`       | Binds a required string to an input or textarea. Supplies the name, value, change handler and `aria` props.                                |
| `aria(path, props?)`            | Connects blur validation, `aria-invalid` and `aria-describedby`. Pass an existing `aria-describedby` to keep help text alongside an error. |
| `errorId(path)`                 | The ID to put on the field's error element.                                                                                                |
| `fieldError(path)`              | The first visible message, or `undefined`.                                                                                                 |
| `fieldErrors(path)`             | All visible messages for the field.                                                                                                        |
| `rootErrors`                    | Whole-form messages and errors without a matching field or parent error element.                                                           |

Use a string for a top-level key. A dot in a key is literal. Use a tuple such as `["todos", 1, "title"]` for a nested path. TypeScript checks paths up to ten segments deep.
If a single control edits a list, use `form.aria("tags")` and render `form.fieldErrors("tags")` in an element with `id={form.errorId("tags")}`.
Leaving the control validates the items too. An error for `["tags", 0]` appears at its own error element if present, then at the closest parent with an error element. If neither exists, it appears in `rootErrors`.

Keep the error element mounted when a child component collapses a section. If the element mounts only when the child opens, the summary can repeat the message until the form renders again.

A field error from the server clears when the user changes the rejected value. A whole-form error stays until reset or another submission.

To split a long form into components, pass `form` as a prop and type it with `ActionForm`. The field names stay checked in each component.

```tsx
import type { ActionForm } from "nextjs-plus/client";
import type { renameTodo } from "./actions";
import type { renameSchema } from "./rename-schema";

// 🧩 Name the return value of useActionForm
type Props = { form: ActionForm<typeof renameSchema, typeof renameTodo> };

// 💡 Show the title and its errors in a separate component
export function TitleField({ form }: Props) {
  return (
    <>
      <label>
        Title <input {...form.fieldProps("title")} />
      </label>
      <p id={form.errorId("title")}>{form.fieldError("title")}</p>
    </>
  );
}
```

##### 5.4.1 Custom controls and lists

Your app decides what clearing a text field means. If clearing a note should delete it, keep the draft as text and convert `""` to `null` in the shared schema.
Start with `initialValues: { note: savedNote ?? "" }` and use `form.fieldProps("note")`. The save function receives a string or `null`.

```ts
// 💡 Treat a blank note as a request to delete it
const noteSchema = z.object({ note: z.string().transform((text) => text || null) });
```

If the draft itself allows `undefined` or `null`, use `aria` and `setValue` to choose what the draft stores.
For `note: z.string().optional()`, this example displays a missing note as empty text and stores `undefined` when the user clears it. For `z.string().nullable()`, use `null` instead.

```tsx
<>
  {/* 🧩 Connect the optional note to its error message */}
  <label>
    Note
    <input
      {...form.aria("note")}
      value={form.values.note ?? ""}
      onChange={(event) => form.setValue("note", event.currentTarget.value || undefined)}
    />
  </label>
  <p id={form.errorId("note")}>{form.fieldError("note")}</p>
</>
```

For radio buttons, give the group a shared name and each choice a fixed `value`. Set `checked` from the draft.
For a string enum such as `z.enum(["home", "work"])`, use `form.aria("list")` and call `form.setValue("list", list)` when the user selects a list.
The [controls example](examples/todo-app/app/%28e2e%29/form-controls/controls.tsx) shows the radio group and a boolean checkbox.

Bind a slider to `form.values.rating`. Start with `null` for an unanswered rating so that zero remains a valid choice.
The [custom control example](examples/todo-app/app/%28e2e%29/rating/form.tsx) handles keyboard input and forwards the accessibility props to the slider.

```tsx
<>
  {/* 🧩 Connect the rating and its message to the draft */}
  <Rating
    {...form.aria("rating")}
    value={form.values.rating}
    onChange={(rating) => form.setValue("rating", rating)}
  />
  <p id={form.errorId("rating")}>{form.fieldError("rating")}</p>
</>
```

For editable lists, give each row a stable, unique ID. Use it as the React key and in `rowKey`.
In the [batch editor](examples/todo-app/app/%28e2e%29/todo-batch/page.tsx), start with **Buy milk** and enter **Buy bread** in the second row.

```tsx
// 🧩 Keep errors with their todos when the list changes
const form = useActionForm(batchSchema, saveBatch, {
  initialValues,
  rowKey: { todos: (todo) => todo.id },
});

// 💡 Remove the selected todo
function removeTodo(id: string) {
  form.setValue("todos", (rows) => rows.filter((row) => row.id !== id));
}
```

The [example action](examples/todo-app/app/%28e2e%29/todo-batch/actions.ts) simulates a conflict with another todo named **Buy bread**. It returns `fail.at(["todos", 1, "title"], "Title already taken.")`.
If you remove **Buy milk** while saving, the message follows **Buy bread** to the first row. Changing the priority keeps the message. Editing the title clears it.
Use `rowKey` only for array fields. Without it, array paths refer to positions. Duplicate keys throw.

##### 5.4.2 Switch between different sets of fields

If a todo can use an existing list or create a new one, put both choices under a single field.
Top-level bindings such as `fieldProps` and `setValue` accept only keys shared by every variant of a root union.
Nesting the union lets you replace the whole choice, so a previous ID cannot stay in the draft when the user types a name.

```ts
// 💡 Choose an existing list or name a new one
const listSchema = z.object({
  list: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("existing"), id: z.string() }),
    z.object({ kind: z.literal("new"), name: z.string().min(1) }),
  ]),
});

// 🧩 Start with the existing list
const form = useActionForm(listSchema, saveList, {
  initialValues: { list: { kind: "existing", id: "42" } },
});

// 🧩 Replace the selection when the user types a new list name
function changeName(name: string) {
  form.setValue("list", { kind: "new", name });
}
```

Connect the name input with `form.aria(["list", "name"])`.

##### 5.4.3 Number text and browser values

Keep unfinished numbers such as `-` or `1,` as strings. Use `inputMode="decimal"` on a text input and convert the value in the shared schema.

```ts
import { numberText } from "nextjs-plus";
import { z } from "zod";

// 🧩 Read 2,5 as 2.5 and reject incomplete numbers
const estimateSchema = z.object({
  hours: numberText({ locale: "de-DE", error: "Enter hours." }),
});
```

By default, `numberText()` accepts a dot as the decimal separator. Use `.pipe(z.number().positive())` to require a positive result.
Use the same schema to turn a saved number back into editable text. For example, `estimateSchema.shape.hours.encode(1.5)` returns `"1,5"`. It also writes small numbers like `0.0000001` without exponents.

Adding a named input doesn't add a draft field. Disabling or removing a control leaves its draft value intact.
If a widget writes to an input bound with `fieldProps`, dispatch a bubbling `input` event or call `setValue` with the new text.
If the widget changes the text silently, the hook can detect a mismatch when you edit another field, leave a field, or submit.
Once detected, the mismatch blocks submission until you edit that field or reset the form.
Unfinished text in a number or date input, such as `-`, also blocks submission. The browser's message appears until the user completes or clears the field, unless your schema already reports an error for it. To clear just that input, call `form.setValue("days", "")`.
Firefox restores typed text after a reload. The hook keeps it for controls bound with `fieldProps` and resets custom controls to the draft.
The browser can display a value differently, for example without the line breaks in a single-line input. The hook preserves the original value in the draft.
Custom controls must call `setValue`. For example, read `event.currentTarget.checked` for a checkbox and `event.currentTarget.files?.[0] ?? null` for a single file.

##### 5.4.4 Check the number format when the locale can change

If the browser and server always use the same fixed number format, you can skip this check.
If the user can change formats, your app needs to send the original locale and check it on the server.

A user opens an English editor and types `1.234`. In another tab they switch to German, where the same text means `1234`.
Keep the locale that the editor started with in the draft. Parse the text with that locale and compare it with the current setting on the server before writing anything.

```ts
// estimate/schema.ts
import { numberText } from "nextjs-plus";
import { z } from "zod";

// 🧩 Use the submitted locale to select the decimal separator
function hoursSchema<L extends "de-DE" | "en-US">(locale: L) {
  return z.object({ locale: z.literal(locale), hours: numberText({ locale }) });
}

// 💡 Allow only the formats the editor offers
export const estimateSchema = z.discriminatedUnion("locale", [
  hoursSchema("de-DE"),
  hoursSchema("en-US"),
]);
```

```ts
// estimate/actions.ts
"use server";

import { ok } from "nextjs-plus";
import { defineFormAction } from "nextjs-plus/server";
import { getUserLocale } from "./locale";
import { estimateSchema } from "./schema";

// 🧩 Read the current locale on every submission
export const saveEstimate = defineFormAction(
  estimateSchema,
  { guard: getUserLocale },
  ({ data, guard, fail }) => {
    // 💡 Ask the user to check the number before accepting a new format
    if (data.locale !== guard) return fail.root("Your number format changed. Check your hours.");

    // 🧩 Return the checked estimate
    return ok(data);
  },
);
```

```tsx
// estimate/form.tsx
"use client";

import { useActionForm } from "nextjs-plus/client";
import { saveEstimate } from "./actions";
import { estimateSchema } from "./schema";

// 💡 Pass the locale that the server read when it opened the editor
export function EstimateForm({ locale }: { locale: "de-DE" | "en-US" }) {
  // 🧩 Keep the original format with the typed text
  const form = useActionForm(estimateSchema, saveEstimate, {
    initialValues: { locale, hours: "" },
  });
  return (
    <form {...form.props}>
      {/* 🧩 Show a field error or a change to the user's number format */}
      <label>
        Hours <input inputMode="decimal" {...form.fieldProps("hours")} />
      </label>
      <p id={form.errorId("hours")}>{form.fieldError("hours")}</p>
      <p role="alert">{form.rootErrors.join(" ")}</p>
      <button>Check hours</button>
    </form>
  );
}
```

The example app [reads the locale](examples/todo-app/app/%28e2e%29/estimate/locale.ts) on the server. Its [editor](examples/todo-app/app/%28e2e%29/estimate/form.tsx) lets the user update the format and review the original text before submitting again.

#### 5.5 Submission and reset

| API                     | What it does                                                                                                        |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `submitter(button)`     | Overrides values for one submission before validation. Handle `null` when no button triggered the submission.       |
| `isPending`             | Tracks the transition while the action and its callbacks run. The hook ignores repeat submissions during a save.    |
| `result`                | The latest action result, initially `null`. A new attempt or manual reset clears it.                                |
| `saved`                 | Data from the last successful action, initially `undefined`. Failures and resets preserve it.                       |
| `onSuccess(data, form)` | Runs after a successful save. Call `form.reset` to [choose what the form shows next](#551-after-a-successful-save). |
| `onError(failure)`      | Runs after the action returns a failure. Local validation errors skip it.                                           |
| `reset()`               | Restores defaults and clears feedback, just like a reset button.                                                    |
| `onReset()`             | Runs whenever the visible draft resets, including from `onSuccess`. Use it to clear a file picker or close a panel. |

A normal submit button or Enter submits the latest draft. If you call `setValue` and submit in the same event handler, the action receives the updated value.

The hook records server errors before calling `onError`, so messages can appear while the callback waits.
If `onError` clears a field with `setValue` before its first `await`, the server message stays visible and the field can still receive focus.
In `onSuccess`, a synchronous `setValue` also lets the callback reset the draft. After an `await`, the hook treats `setValue` as a new edit.

A `submitter` override leaves `form.values` unchanged. For example, if **Preview** fails, **Save** still uses the original intent.
A successful **Preview** counts as a success just like **Save**. Unless you call `form.reset` in `onSuccess`, the previewed draft becomes the new default for **Reset**. To preview without changing the defaults, use a separate `type="button"` that reads `form.values` without submitting.

##### 5.5.1 After a successful save

Choose what the form shows next by calling `form.reset` in `onSuccess`. Use the `form` argument of the callback, not the value returned by the hook.

| Form                | In `onSuccess`                           | What the user sees                           |
| ------------------- | ---------------------------------------- | -------------------------------------------- |
| Create a todo       | `form.reset()`                           | The previous defaults, such as empty fields. |
| Rename a todo       | `form.reset({ id, title: saved.title })` | The title returned by the Server Action.     |
| Keep the draft open | No call                                  | The submitted values.                        |

```tsx
// 🧩 Clear the form for the next todo
const form = useActionForm(todoSchema, createTodo, {
  initialValues: { title: "", hours: "", label: "home" },
  onSuccess: (_, form) => form.reset(),
});
```

The values shown in the table also become the defaults for the reset button. Pass a complete draft to `form.reset`, including the ID.
The [todo form](examples/todo-app/app/todos/todo-form.tsx) uses both variants.

If the user edits during a save, `form.reset` only updates the defaults. The newer edits stay on screen, even if the user restored the original value.
This protection also applies if a delayed callback calls `form.reset` after `onSuccess` returns. Once a new submission starts, the hook ignores resets from earlier submissions.
If the user edited during the save, all fields keep validating as the user types, including fields they haven't visited yet.

A manual reset during a save takes effect immediately. A later success can update `saved` and the defaults for the next reset. The response leaves the visible draft and cleared feedback alone.

See the [file and submit button example](examples/todo-app/app/%28e2e%29/form-controls/form.tsx) for a separate **Preview** button and a file picker.

### 6. Cache helpers

After you rename **Buy milk**, both the todo page and the home list should show **Buy oat milk**.
Give each cached result a tag. After the write, use the same tags to tell Next.js which results to refresh.
Next.js accepts any string as a tag. If the two tags differ by one letter, nothing fails and users keep seeing **Buy milk**.
With these helpers, both places use the same definition, and TypeScript flags a wrong name or a missing argument.

Import the helpers from `nextjs-plus/server` on the server.
To use `"use cache"`, enable [Cache Components](https://nextjs.org/docs/app/api-reference/config/next-config-js/cacheComponents) in `next.config.ts`.

#### 6.1 Define tags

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
- The function returns a string, a number, or a list of them. Each part is encoded separately, so two different todos can't end up with the same tag. For example, `tags.todo("a:b", "c")` returns `"todo:a%3Ab:c"`.
- A tag can be at most 256 characters long. Next.js ignores longer tags, so the helpers throw a `RangeError` instead. For long values, use a short ID or a hash.
- Tags aren't secret. Keep private data out of them.

#### 6.2 Check access before a cached read

On a cache hit, Next.js skips the function body, including any access checks inside it. A user who has lost access could still get the cached todo.
`guarded(guard, query)` runs the guard on every call. The guard gets the query arguments and must throw to deny access.
A query guard must return nothing on success. Returning any value, even `false`, throws a `TypeError`.
A [form action guard](#53-validation-and-access) can also return data for its handler.

In the [workspace store](examples/todo-app/app/workspace/store.ts), `getWorkspace` checks the current session and `loadTodos` reads the viewer's todos.
Keep both cached functions private so callers go through the access check.

```ts
// app/workspace/store.ts
import { notFound } from "next/navigation";
import { cacheTags, guarded } from "nextjs-plus/server";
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
  todo: guarded(requireAccess, readTodo),
  list: guarded(requireAccess, readList),
};
```

Call `queries.todo` and `queries.list` outside any `"use cache"` function so the guard always runs.
Pass IDs as strings or numbers. Include the viewer ID in the arguments when viewers see different data.
For a list that shows both labels, [tag it with both list tags](examples/todo-app/app/workspace/store.ts).

#### 6.3 Refresh related views

The [rename action](#51-validate-and-save-on-the-server) calls `refreshTodo` after it saves the title.
Renaming todo `42` in the home list of workspace `w1` invalidates `todo:w1:42` and `list:w1:home`. The next read of either view waits for fresh data.

```ts
// app/todos/refresh.ts
import { updateTags, type CacheTag } from "nextjs-plus/server";
import { tags, type Label } from "./tags";

// 🧩 Only tags from defineCacheTags belong in this list
function affectedTags(workspaceId: string, todo: { id: string; label: Label }): CacheTag[] {
  return [tags.todo(workspaceId, todo.id), tags.list(workspaceId, todo.label)];
}

// 💡 Call this after saving the new title
export function refreshTodo(workspaceId: string, todo: { id: string; label: Label }) {
  // 🧩 Invalidate both tags in one call
  updateTags(...affectedTags(workspaceId, todo));
}
```

If an edit moves the todo between lists, [refresh the old list too](examples/todo-app/app/todos/refresh.ts).

| Call                                          | What it does                                                                                                                                                                                                                                                                              |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `cacheTags(...tags)`                          | Tags the current cached result, so you can refresh it later. Wraps [`cacheTag`](https://nextjs.org/docs/app/api-reference/functions/cacheTag).                                                                                                                                            |
| `updateTags(...tags)`                         | The next read waits for fresh data. Use it in a Server Action, so users see their own change right away. Wraps [`updateTag`](https://nextjs.org/docs/app/api-reference/functions/updateTag).                                                                                              |
| `revalidateTags({ profile: "max" }, ...tags)` | The next read may get old data while Next.js refreshes it, so nobody waits. Use it in [Route Handlers](https://nextjs.org/docs/app/getting-started/route-handlers), where `updateTag` throws. Wraps [`revalidateTag`](https://nextjs.org/docs/app/api-reference/functions/revalidateTag). |

All three accept only tags from `defineCacheTags`, not plain strings.
They skip `false`, `null`, `undefined`, `""`, and `0`, so you can write `todo && tags.todo(workspaceId, todo.id)`. They also remove duplicates.
Next.js drops tags beyond the first 128, and those results would stay old. `cacheTags` throws a `RangeError` instead.
For larger lists, tag the whole collection.

### 7. FormData

Use `parseFormData` in a Route Handler or to validate server values alongside submitted fields, as in [`changeTodo`](examples/todo-app/app/todos/change.ts).
It returns the same result type as Zod's `safeParse`.

#### 7.1 Typed names and server values

```ts
import { formFields, parseFormData } from "nextjs-plus";
import { renameSchema } from "./rename-schema";

// 🧩 Get typed field names from the schema
const fields = formFields(renameSchema);

// 💡 Submit the ID and a title with extra spaces
const form = new FormData();
form.set(fields.id, "42");
form.set(fields.title, "  Buy oat milk  ");

// 🧩 Read the title after Zod trims it
const result = parseFormData(renameSchema, form);
// { success: true, data: { id: "42", title: "Buy oat milk" } }

// 💡 Try the same form with a blank title
form.set(fields.title, "   ");
const invalid = parseFormData(renameSchema, form);
if (!invalid.success) {
  console.log(invalid.error.issues[0]?.message); // "Enter a title."
}
```

If the `name` of an input has a typo, the browser submits the value under the wrong name and your schema never sees it.
`formFields` gives you typed names for HTML controls, so TypeScript finds the typo.

Pass `extra` when a schema needs a value that the user must not choose, such as the author of a todo.
If the author came from the form, a user could change it and save a todo under someone else's name.
Read that value on the server and pass `extra` as a plain object. Validation fails if the form sends the same key.

```ts
// app/todos/read-rename.ts
import { parseFormData } from "nextjs-plus";
import { z } from "zod";
import { renameSchema } from "./rename-schema";

// 💡 Add the author to the fields from the form
const authoredSchema = renameSchema.extend({ authorId: z.string() });

export function readRename(form: FormData, session: { userId: string }) {
  // 🧩 Take the author from the session and reject a form that sends its own
  return parseFormData(authoredSchema, form, { extra: { authorId: session.userId } });
}
// { success: true, data: { id: "42", title: "Buy oat milk", authorId: "u1" } }
```

The todo app does this when you [complete or delete a todo](examples/todo-app/app/todos/change.ts).

#### 7.2 Field rules

Use a flat `z.object` with synchronous fields. TypeScript flags unsupported inputs such as nested objects, unions, and arrays of objects.
The decoder also checks at runtime and throws a `TypeError` that names the field.
A transform can still turn a supported input into an object because the decoder reads the input side of the schema.

| Input         | Result                                                                                                                                |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Missing field | Zod applies the field's `optional` or `default` rule.                                                                                 |
| Empty text    | Becomes `null` if the field is nullable. Otherwise, strings stay `""` and other types count as missing.                               |
| Repeated name | Arrays keep every value. A non-array field fails, so no value is dropped without an error.                                            |
| Checkbox      | `on` and `true` mean checked. An unchecked box sends nothing, so use `z.boolean().default(false)`.                                    |
| Number        | Uses [URL number rules](#13-field-types), unless you set `locale`.                                                                    |
| Date          | Use `z.iso.date()` for `<input type="date">`, which submits a day without a time. `z.date()` needs a full timestamp with a time zone. |
| File          | `z.file()` keeps any file with a name. An empty file without a name counts as missing.                                                |

For optional text such as a link, use `z.url().nullable().default(null)`. The parsed result contains `null` if the user leaves the input blank or the form doesn't render it.
With `z.url().optional()`, a blank input still fails, because the browser submits `""`.

For a group of checkboxes, use an array so you keep every checked value.
For example, the [list filters](#1-search-params) can reuse the `label` schema for both checkboxes.

```ts
import { z } from "zod";
import { label } from "./filters";

// 💡 Allow any number of selected labels
const labelsSchema = z.object({ labels: z.array(label).default([]) });
// Checking both boxes produces { labels: ["home", "work"] }
```

If one value can't be converted, the other fields are still checked, so the user can fix everything at once. Errors follow the order of the fields in the schema.
For example, a blank title and `abc` for hours produce both errors in one submission.
Rules for the whole object, such as a `refine` that compares two fields, wait until every value converts.
Rules for a whole array wait until all of its items convert.
Otherwise, the user could see an error about a value that the form couldn't read.
For malformed numbers, dates, and booleans, the field's Zod message takes priority.
With `z.number("Enter a number of hours.").optional()`, the user sees "Enter a number of hours." once.

Fields that the schema doesn't declare are ignored, so extra fields in a request never reach the parsed result.
Use plain field names. Line breaks and `%` in a name can change during upload.

#### 7.3 Number formats

By default, the parser accepts numbers with a dot, such as `2.5`. In Germany, people write `2,5`, and the form would reject it.
Set `locale` if users type numbers into a text input in their own format.

A form with a `locale` can also contain an `<input type="number">`. The browser may show `2,5` in that input, but it always submits `2.5`.
Read as German, that dot separates thousands. The form would reject `2.5` and turn `1.234` into `1234`.
List these fields in `nativeNumbers`, so the dot stays a decimal point. Without a `locale`, you don't need `nativeNumbers`.

Pass both options to `parseFormData` when a request mixes localized text with native number inputs.

```ts
import { parseFormData } from "nextjs-plus";
import { z } from "zod";

// 💡 Read hours from a German text input and days from a number input
const estimate = z.object({ hours: z.number(), days: z.number() });

export function readEstimate(body: FormData) {
  // 🧩 Read "2,5" hours and "1.5" days
  return parseFormData(estimate, body, { locale: "de-DE", nativeNumbers: ["days"] });
}
```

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

These are the current priorities. Some may only need an example in the todo app.

| Priority | Proposal                | Purpose                                                                      |
| -------- | ----------------------- | ---------------------------------------------------------------------------- |
| 1        | Concurrent edits        | Keep the user's draft when another tab has saved a newer version.            |
| 2        | Combined route parsing  | Read path and search parameters in one call, checking the path first.        |
| 3        | Filter links            | Change one filter in a link or redirect while keeping the rest of the query. |
| 4        | Unsaved changes         | Show unsaved edits and refresh drafts that have no local changes.            |
| 5        | Multiple submit intents | Apply different validation rules to **Save draft** and **Publish**.          |
| 6        | Pagination              | Redirect to the last page when the current page no longer exists.            |
| 7        | Partial edits           | Tell an unchecked box from a field the form left out.                        |
| 8        | Client path parameters  | Read validated path parameters in a Client Component.                        |

Longer-term ideas include a linked error summary, mapping Postgres constraint errors to fields and checking cache usage with an ESLint plugin.

## Design principles

We test each public API in the [todo app](examples/todo-app/app).

- Assume JavaScript is enabled. Forms don't need to work before JavaScript loads.
- Each helper solves a common App Router or React problem and imports only what it needs.
- TypeScript infers types from your code. Filters, forms, and Server Actions can share Zod fields.
- You can always skip a helper and use `searchParams`, `useActionState`, or `"use cache"` directly.
- Unit tests cover behavior, type tests cover inference, and Playwright tests run the packaged library in Next.js.
