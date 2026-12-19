# nextjs-plus

Type-safe helpers for everyday Next.js App Router tasks: URL filters, links, forms, Server Actions, and cache tags.

Define your fields once with Zod and reuse them on the server, on the client, and in the URL.
You skip the hand-written parsing, validation, and error mapping between those layers.
Each helper works on its own, so you can adopt one at a time.

## TL;DR

🧩 marks nextjs-plus code. 💡 marks code you write yourself.

1. **[Search params](#1-search-params)** · `nextjs-plus/search-params`

   🧩 Declare each query parameter once with Zod, so Server and Client Components read the URL into the same typed values with defaults for missing or invalid input.

   💡 **Example:** Read `?page=2&labels=home&labels=work` as the number `2` and a list of two labels.

   ```ts
   // 💡 Bring your own schemas
   const page = z.coerce.number().int().positive();
   const label = z.enum(["home", "work"]);

   // 🧩 Describe the query once, then read it
   const filters = defineSearchParams({ page: sp.number(page).default(1), labels: sp.list(label) });
   const values = filters.parse({ page: "2", labels: ["home", "work"] });
   // Result: { page: 2, labels: ["home", "work"] }
   ```

2. **[Typed routes](#2-typed-routes)** · `nextjs-plus/routes`

   🧩 Build links from the route types Next.js generates, so TypeScript flags a mistyped path or a missing parameter before it becomes a broken link.

   💡 **Example:** Link to todo 42 and keep the filters from example 1.

   ```ts
   // 🧩 TypeScript rejects paths that don't exist in your app
   const todo = route("/todos/[todoId]", { search: filters });
   const href = todo.href({ todoId: 42 }, values);
   // Result: "/todos/42?page=2&labels=home&labels=work"
   ```

3. **[Client URL state](#3-client-url-state)** · `nextjs-plus/search-params/client`

   🧩 Update URL filters from Client Components with typed values, so your controls show the change immediately while the server renders the new results.

   💡 **Example:** Select the `home` label, reset the page to 1, and add a browser history entry.

   ```ts
   // 🧩 In a Client Component
   const { set } = useSearchParamsState(filters);

   // 💡 Bring your own event handler. `null` resets `page` to its default.
   function showHome() {
     set({ labels: ["home"], page: null }, { history: "push" });
   }
   // Result: The URL becomes "?labels=home". Back restores the old filters.
   ```

4. **[Form data](#4-form-data)** · `nextjs-plus/form-data`

   🧩 Check `FormData` against a Zod schema without losing repeated values, such as a group of checkboxes.

   💡 **Example:** Keep every checked label and pass the valid filters to `set` from example 3.

   ```ts
   // 💡 Bring your own schema, reusing `page` and `label` from example 1
   const schema = z.object({ page: page.nullable(), labels: z.array(label).default([]) });

   // 🧩 Read every value for each field
   const result = parseFormData(schema, formData);
   // Result for "page=&labels=home&labels=work": { page: null, labels: ["home", "work"] }

   // 💡 Bring your own logic: pass valid filters to `set` from example 3
   if (result.success) set(result.data);
   ```

5. **[Action results](#5-action-results)** · `nextjs-plus/actions`

   🧩 Return success or errors from a Server Action in one typed shape, so the UI can show each error next to its field.

   💡 **Example:** Validate the submission and return either the intent or Zod's field errors.

   ```ts
   // 💡 Bring your own Server Action and schema (`changeSchema`)

   // 🧩 Validate the form and return Zod's messages with their field names
   const result = parseFormData(changeSchema, formData);
   if (!result.success) return fail.fromSchema(result.error);

   // 💡 Bring your own logic: check ownership and save the change

   // 🧩 Return typed data to the client
   return ok({ intent: result.data.intent });
   // Result: { status: "success", data: { intent } }
   // or { status: "error", issues: [{ path, message }] }
   ```

6. **[Action callbacks](#6-action-callbacks)** · `nextjs-plus/actions/client`

   🧩 Run client code, such as showing a notice, exactly once for each Server Action result.

   💡 **Example:** Show "Completed" or "Deleted" after a successful change and clear the notice on error.

   ```ts
   // 💡 Bring your own Server Action (`changeTodo`) and notice (`notify`)

   // 🧩 Wrap the action from example 5
   const save = withCallbacks(changeTodo, {
     onSuccess: ({ intent }) => notify(intent === "complete" ? "Completed" : "Deleted"),
     onError: () => notify(""),
   });
   const [result, action, pending] = useActionState(save, null);
   ```

7. **[Action forms](#7-action-forms)** · `nextjs-plus/actions/client`

   🧩 Connect a form to a Zod schema and a Server Action, with browser-side validation and accessible error messages built in.

   💡 **Example:** Create a todo with a title field and its error message.

   ```tsx
   // 💡 Bring your own schema (`todoSchema`) and Server Action (`createTodo`)

   // 🧩 Connect them
   const form = useActionForm(todoSchema, createTodo);

   // 💡 Bring your own markup. Spread the helpers onto native elements.
   <form {...form.props}>
     <input {...form.fieldProps("title")} aria-label="Title" />
     <p id={form.errorId("title")}>{form.fieldErrors("title").join(" ")}</p>
     <button disabled={form.isPending}>Create todo</button>
   </form>;
   ```

8. **[Cache helpers](#8-cache-helpers)** · `nextjs-plus/cache`

   🧩 Name cache tags with typed functions, so the code that caches data and the code that refreshes it always use the same tag.

   💡 **Example:** Tag a cached todo and refresh it after a Server Action changes it.

   ```ts
   // 🧩 Declare each tag once
   const tags = defineCacheTags({
     todo: tag((workspaceId: string, id: string) => [workspaceId, id]),
   });

   // 🧩 In a cached read. The tag is "todo:w1:42".
   cacheTags(tags.todo("w1", "42"));

   // 💡 Bring your own Server Action. After the write succeeds, refresh the tag.
   updateTags(tags.todo("w1", "42"));
   ```

## Installation

```sh
npm install nextjs-plus
```

### Requirements

This is a new library, use it at your own risk. It needs Next.js 16 (any version except [16.0.11](#22-path-parameters)), React 19, and Zod `^4.4.0`.
Features that run in the browser need JavaScript.
To see every helper working together, [run the todo app](#development).

## Features

## 1. Search params

Next.js gives you query parameters as strings.
`defineSearchParams(fields)` describes each parameter once and converts it to a typed value and back.
The server and the browser use the same rules.

💡 **Example:** The todo list filters by page, labels, and search text. The page defaults to 1.

<!-- prettier-ignore -->
```ts
// app/todos/filters.ts
import { defineSearchParams, sp, type InferSearchParams } from "nextjs-plus/search-params";
import { z } from "zod";

// 💡 Bring your own schemas
export const page = z.coerce.number().int().positive();
export const label = z.enum(["home", "work"]);

// 🧩 Fields without a default become `null` when missing
export const filters = defineSearchParams({
	page: sp.number(page).default(1),
	labels: sp.list(label),
	q: sp.string(),
});

// 🧩 The parsed type, for props and helpers
export type Filters = InferSearchParams<typeof filters>;
```

### 1.1 Reads and writes

💡 **Example:** Read a query string, change the page, and write it back.

```ts
// 💡 Bring your own query, such as a page's `searchParams` or `useSearchParams()`
const query = new URLSearchParams("page=2&labels=home&labels=work");

// 🧩 Read the URL into typed values
const values = filters.parse(query);
// { page: 2, labels: ["home", "work"], q: null }

// 🧩 Write typed values back. Default values are left out of the URL.
filters.serialize({ ...values, page: 1 }).toString();
// "labels=home&labels=work"
```

| API                                 | What it does                                                                                  |
| ----------------------------------- | --------------------------------------------------------------------------------------------- |
| `filters.parse(input, options?)`    | Reads a `URLSearchParams` or a page's `searchParams`. Returns a promise only if you pass one. |
| `filters.serialize(values)`         | Returns a new `URLSearchParams`. Leaves out defaults and unknown keys.                        |
| `filters.keys`                      | The parameter names. `filters.keys.page` is `"page"`.                                         |
| `filters.defaults`                  | The default values: `{ page: 1, labels: null, q: null }`.                                     |
| `InferSearchParams<typeof filters>` | The parsed type. Fields with a default are never `null`.                                      |

In a Server Component, use `await filters.parse(props.searchParams)`.
In a Client Component, use `filters.parse(useSearchParams())`, or [update the URL with the hook](#3-client-url-state).

### 1.2 Defaults and errors

Missing, empty, and invalid values fall back to the default, or to `null` if there is none.
Defaults are checked against the schema when you define the field.

| Call                                                   | Result                                       |
| ------------------------------------------------------ | -------------------------------------------- |
| `filters.parse({ page: "0" })`                         | `page` falls back to `1`.                    |
| `filters.parse({ page: "0" }, { onInvalid: "throw" })` | Throws a `ZodError` listing every bad field. |
| `filters.serialize({ page: 0 })`                       | Throws a `ZodError` for `page`.              |
| `filters.serialize({ page: null })`                    | Removes `page`. The next read returns `1`.   |

### 1.3 Field types

Each field takes an optional Zod schema. `sp.list` needs a schema for its items.

| Field                 | Accepts in the URL                                                        |
| --------------------- | ------------------------------------------------------------------------- |
| `sp.string(schema?)`  | Any text. Keeps spaces and leading zeros.                                 |
| `sp.number(schema?)`  | Plain decimals such as `-1.5`. Not `+1`, `1e2`, or values with spaces.    |
| `sp.boolean(schema?)` | Only `true` and `false`.                                                  |
| `sp.date(schema?)`    | ISO timestamps with a time zone, such as `2026-01-31T09:00Z`. Writes UTC. |
| `sp.list(item)`       | Repeated keys, such as `labels=home&labels=work`. Keeps order.            |

Scalar fields use the first value if a key appears more than once.
The helpers convert the text before Zod sees it, so `z.coerce.number()` still rejects `1e2`.
Schemas must be synchronous and must accept their own output unchanged. Unions, pipes, and transforms aren't supported.

<details>
<summary>Edge cases</summary>

- In `labels=home&labels=`, the empty item makes the whole list invalid.
- When writing, `null`, `""`, and `[]` remove a field. `undefined` throws.
- `sp.number` uses JavaScript numbers, so very large IDs lose precision. Use `sp.string` for those.
- Encode the `+` in a time zone offset as `%2B` in the URL.

</details>

## 2. Typed routes

`route(path, options?)` builds links and redirects without string templates.
TypeScript checks each path against the route types Next.js generates.
If you rename a page or a parameter, the build fails instead of the link.

Pass `search` to add typed query parameters to the route.

💡 **Example:** The todo app declares all its routes in one file.

<!-- prettier-ignore -->
```ts
// app/routes.ts
import { route } from "nextjs-plus/routes";
import { filters } from "./todos/filters";

// 🧩 Declare each route once
export const routes = {
	todos: route("/todos", { search: filters }),
	newTodo: route("/todos/new"),
	todo: route("/todos/[todoId]", { search: filters }),
	todoApi: route("/api/todos/[todoId]", { search: filters }),
};

// 🧩 Path parameters are encoded. The default page is left out.
routes.todo.href({ todoId: "Buy milk" }, { page: 1, labels: ["home"] });
// "/todos/Buy%20milk?labels=home"
```

### 2.1 Links and requests

| Call                                                       | What it does                                                                                 |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `routes.todos.href(search?)`                               | Returns a link to the list.                                                                  |
| `routes.todo.href(params, search?)`                        | Fills in the path parameters and adds the query.                                             |
| `await routes.todo.parseSearchParams(props)`               | Reads the query in a [page](examples/todo-app/app/todos/%5BtodoId%5D/page.tsx).              |
| `await routes.todoApi.parseSearchParams(request, context)` | Reads the query in a [Route Handler](examples/todo-app/app/api/todos/%5BtodoId%5D/route.ts). |

`href` starts with an empty query. To keep the current filters, pass them in.

💡 **Example:** The [todo page](examples/todo-app/app/todos/%5BtodoId%5D/page.tsx) reads its filters and links back to the list with the same filters.

<!-- prettier-ignore -->
```tsx
// 💡 Bring your own page
export default async function Page(props: PageProps<"/todos/[todoId]">) {
	// 🧩 Invalid filters redirect to a clean URL
	const filters = await routes.todo.parseSearchParams(props);

	// 🧩 Keep the filters on the way back
	return <Link href={routes.todos.href(filters)}>Back to todos</Link>;
}
```

### 2.2 Path parameters

| Template                | Argument                      | Path                |
| ----------------------- | ----------------------------- | ------------------- |
| `/todos/[todoId]`       | `{ todoId: "a/b" }`           | `/todos/a%2Fb`      |
| `/files/[...path]`      | `{ path: ["home", "notes"] }` | `/files/home/notes` |
| `/archive/[[...parts]]` | `{}` or nothing               | `/archive`          |

Pass raw values. `href` encodes them once. Empty segments, `.`, and `..` throw a `TypeError`.

Route types come from `typedRoutes: true` in [`next.config.ts`](examples/todo-app/next.config.ts).
Run `next typegen`, `next dev`, or `next build` to update them.
For a path Next.js doesn't know about, use `route("/legacy/[id]", { typedRoutes: false })`.

**Known Next.js bug:** some versions (16.0.10, 16.0.11, 16.1.7, 16.2.12, 16.3.8) return HTTP 500 for page IDs that contain `%`.
If your IDs can contain `%`, use a version that passes the [route tests](e2e/tests/routes.spec.ts), such as 16.4.6 or 16.5.2.

### 2.3 Invalid filters

By default, `parseSearchParams` redirects to a URL without the invalid values.
Choose another behavior with `onInvalid`:

| `onInvalid`            | Result for `/todos/42?page=0&labels=home`                           |
| ---------------------- | ------------------------------------------------------------------- |
| `"redirect"` (default) | Redirects to `/todos/42?labels=home`.                               |
| `"fallback"`           | Keeps the URL and returns `{ page: 1, labels: ["home"], q: null }`. |
| `"throw"`              | Throws a `ZodError` for `page`.                                     |

In a custom `.refine()` check, return `false` instead of throwing, so the redirect removes the right key.

## 3. Client URL state

`useSearchParamsState(definition, defaults?)` lets Client Components change URL filters with typed values.
Controls show the new value right away while Next.js loads the matching results.
All controls that use the same definition share their pending changes.

Define `filters` outside the component. Creating it during render discards unsent changes.

💡 **Example:** A **Home** button shows only home todos.

<!-- prettier-ignore -->
```tsx
// app/todos/home-filter.tsx
"use client";

import { useSearchParamsState } from "nextjs-plus/search-params/client";
import { filters } from "./filters";

// 💡 Bring your own component
export function HomeFilter() {
	// 🧩 `history: "push"` lets Back restore the previous filters
	const { set, isPending } = useSearchParamsState(filters, { history: "push" });

	return (
		// 🧩 `null` resets `page` to its default
		<button aria-busy={isPending} onClick={() => set({ labels: ["home"], page: null })}>
			Home
		</button>
	);
}
```

**Result:** At `/todos?page=2&labels=work`, **Home** goes to `/todos?labels=home`. **Back** returns to page 2.

### 3.1 Updates and history

| Return value           | What it does                                                            |
| ---------------------- | ----------------------------------------------------------------------- |
| `values`               | The current filters, including changes the server hasn't seen yet.      |
| `isPending`            | `true` until the server responds.                                       |
| `set(patch, options?)` | Changes the given fields. `null` removes a field. Invalid values throw. |
| `reset(options?)`      | Removes all declared filters.                                           |
| `cancelPending()`      | Drops changes that haven't been sent yet.                               |

You can set these options on the hook or on a single `set` or `reset` call:

| Option        | Default                                | Alternative                                     |
| ------------- | -------------------------------------- | ----------------------------------------------- |
| `navigation`  | `"server"` loads fresh results.        | `"shallow"` changes only the URL.               |
| `history`     | `"replace"` updates the current entry. | `"push"` adds a new entry, so Back works.       |
| `unknownKeys` | `"keep"` keeps other query parameters. | `"drop"` removes them.                          |
| `debounceMs`  | `0` sends the request immediately.     | A delay in milliseconds. Only `set` accepts it. |

For shallow updates, `selectHistoryState(state)` decides which of your app's fields to keep in `history.state`.

### 3.2 Debounced search

💡 **Example:** The [search input](examples/todo-app/app/todos/status-filter.tsx) filters as the user types.

<!-- prettier-ignore -->
```tsx
// 🧩 `values` includes changes the server hasn't seen yet
const { values, set } = useSearchParamsState(filters);

// 💡 Bring your own input
<input
	type="search"
	value={values.q ?? ""}
	// 🧩 Request results 300 ms after the last keystroke
	onChange={(event) => set({ q: event.target.value, page: null }, { debounceMs: 300 })}
/>;
```

The input updates on every keystroke. Only the request waits.

### 3.3 Links that ask for confirmation

**Back**, **Forward**, and normal links cancel pending changes.
If a link can block navigation, for example to ask "Discard changes?", add `data-search-params="manual"` to it.
Then call `cancelPending()` yourself once the user confirms.

## 4. Form data

`parseFormData(schema, formData, options?)` checks `FormData` against a Zod schema.
It works in Client Components and Server Actions.

Unlike `Object.fromEntries(formData)`, it keeps every value of a repeated field, such as checked checkboxes.
`formFields(schema)` gives you typed names for the `name` attribute.

💡 **Example:** A filter form with an optional page number and any number of labels.

<!-- prettier-ignore -->
```ts
// app/todos/filter-form.ts
import { formFields, parseFormData } from "nextjs-plus/form-data";
import { z } from "zod";
import { label, page } from "./filters";

// 💡 Bring your own schema, reusing `page` and `label` from section 1
const schema = z.object({
	page: page.nullable(),
	labels: z.array(label).default([]),
});

// 🧩 `fields.labels` is "labels"
export const fields = formFields(schema);

export function readFilters(formData: FormData) {
	// 🧩 Keeps every checked label
	return parseFormData(schema, formData);
}
```

**Result:** `page=&labels=home&labels=work` becomes `{ page: null, labels: ["home", "work"] }`.
You can pass it straight to [`set`](#31-updates-and-history).

### 4.1 Results and errors

`parseFormData` returns a normal Zod result:

- If `result.success` is `true`, `result.data` holds the values.
- If it is `false`, `result.error.issues` lists each invalid field.

The schema must be a flat `z.object` with synchronous fields. Nested objects and unions throw a `TypeError`.

### 4.2 Field rules

| Input         | Result                                                                                             |
| ------------- | -------------------------------------------------------------------------------------------------- |
| Missing field | Zod applies the field's `optional` or `default` rule.                                              |
| Empty text    | Strings stay `""`. An empty number, date, or boolean becomes `null` if allowed, otherwise missing. |
| Repeated name | Arrays keep every value. A non-array field fails.                                                  |
| Checkbox      | `on` and `true` mean checked. An unchecked box sends nothing.                                      |
| Number        | Uses [URL number rules](#13-field-types), unless you set `locale`.                                 |
| Date          | Use `z.iso.date()` for a calendar date. `z.date()` needs a full timestamp with a time zone.        |
| File          | `z.file()` keeps any file with a name. An empty file without a name counts as missing.             |

Use plain field names. Line breaks and `%` in a name can change during upload.

### 4.3 Options

| Option          | What it does                                                                              |
| --------------- | ----------------------------------------------------------------------------------------- |
| `locale`        | Reads numbers in a local format. With `"de-DE"`, `"2,5"` means `2.5`.                     |
| `nativeNumbers` | Fields from `<input type="number">`, which always use a dot. For example, `["hours"]`.    |
| `extra`         | Adds trusted server values, such as `{ authorId }`. Fails if the form sends the same key. |

Pass `extra` as a plain object, for example `{ authorId: session.userId }`.
Fields that the schema doesn't declare are ignored.

## 5. Action results

Your UI needs to know whether a Server Action worked and, if not, which field each error belongs to.
`ok(data)` and `fail` return both cases in one typed shape. Check `result.status` to tell them apart.
Import them from `nextjs-plus/actions`.

💡 **Example:** A Server Action completes or deletes a todo. It reads the author ID from the session, not from the form.
The [todo buttons](examples/todo-app/app/todos/todo-buttons.tsx) call it through React's `useActionState`.

<!-- prettier-ignore -->
```ts
// app/todos/actions.ts
"use server";

import { revalidatePath } from "next/cache";
import { fail, ok } from "nextjs-plus/actions";
import { parseFormData } from "nextjs-plus/form-data";
import { z } from "zod";
import { routes } from "../routes";
import { getWorkspace } from "../workspace/store";
import { changeSchema } from "./todo-schema";

// 💡 Bring your own schema, extended with a trusted author ID
const changeWithAuthor = changeSchema.extend({ authorId: z.uuid() });

// 💡 Bring your own Server Action
export async function changeTodo(_previous: unknown, form: FormData) {
	const workspace = await getWorkspace();
	// 🧩 An error for the whole form
	if (!workspace) return fail.root("Open a workspace first.");

	// 🧩 Add the author ID on the server
	const result = parseFormData(changeWithAuthor, form, { extra: { authorId: workspace.userId } });
	// 🧩 Return Zod's messages with their field names
	if (!result.success) return fail.fromSchema(result.error);

	// 💡 Bring your own logic: check ownership and save the change
	const { todoId, authorId, intent } = result.data;
	const todo = workspace.todos.find((item) => item.id === todoId && item.authorId === authorId);
	if (!todo) return fail.root("Todo unavailable.");
	if (intent === "complete") todo.status = "done";
	else workspace.todos = workspace.todos.filter((item) => item !== todo);

	revalidatePath(routes.todos.href());
	// 🧩 Typed data for the client
	return ok({ intent });
}
// { status: "success", data: { intent: "complete" } }
// or { status: "error", issues: [{ path: ["todoId"], message: "Invalid todo ID." }] }
```

The todo app refreshes only the affected views with [cache tags](#83-refresh-related-views) instead of `revalidatePath`.

### 5.1 Success and failure

| Call                                    | Result                                                                 |
| --------------------------------------- | ---------------------------------------------------------------------- |
| `ok(data)`                              | `{ status: "success", data }`. `data` keeps its type on the client.    |
| `fail.root("Todo unavailable.")`        | An error for the whole form, with an empty path.                       |
| `fail.fields({ title: ["Too short"] })` | Errors for specific fields. Pass root messages as a second argument.   |
| `fail.fromSchema(error)`                | Copies every Zod message and its path, such as `["items", 2, "name"]`. |

A failure always contains at least one `{ path, message }`. An empty failure throws a `TypeError`.
Show errors without a matching field in a summary at the top of the form.

### 5.2 What reaches the client

Everything you return is sent to the browser. Return only messages and data the user may see.
`fail.fromSchema` drops the submitted values and keeps only the messages.
Let unexpected errors and redirects throw as usual.

## 6. Action callbacks

`withCallbacks(action, callbacks)` runs one-time client code, such as closing a dialog or showing a notice, after a Server Action finishes.
Each result runs its callback once, even if the form has already disappeared.
For inline errors and loading states, use the state from [`useActionState`](https://react.dev/reference/react/useActionState) instead.

💡 **Example:** A delete button shows a notice somewhere else on the page.

<!-- prettier-ignore -->
```tsx
// app/todos/delete-button.tsx
"use client";

import { withCallbacks } from "nextjs-plus/actions/client";
import { useActionState } from "react";
import { changeTodo } from "./actions";
import { changeFields } from "./todo-schema";

// 💡 Bring your own component and notice
export function DeleteButton({ id, notify }: { id: string; notify: (text: string) => void }) {
	const [result, action, pending] = useActionState(
		// 🧩 Each result runs exactly one callback
		withCallbacks(changeTodo, {
			onSuccess: () => notify("Todo deleted"),
			onError: () => notify(""),
		}),
		null,
	);

	return (
		// 💡 Bring your own markup. `result` still holds the last result for inline errors.
		<form action={action}>
			<input type="hidden" name={changeFields.todoId} value={id} />
			<button name={changeFields.intent} value="delete" disabled={pending}>Delete</button>
			{result?.status === "error" && <p role="alert">{result.issues[0].message}</p>}
		</form>
	);
}
```

### 6.1 Callback timing

| The action…        | Runs                                              |
| ------------------ | ------------------------------------------------- |
| returns `ok(data)` | `onSuccess(data)`                                 |
| returns `fail…`    | `onError(result)`, with the full list of `issues` |
| throws             | Neither. The error is passed on.                  |

Both callbacks are optional. Rerenders never run them.
The wrapped action waits for the callback and returns the original result.
If a callback throws, the wrapped action throws too, even though the server may have saved the change.

### 6.2 Native submission

Callbacks need JavaScript. If the form must also work before JavaScript loads, see [Action forms: native submission](#73-native-submission).

## 7. Action forms

`useActionForm(schema, action, options?)` connects a normal HTML form to a Zod schema and a Server Action.
It validates in the browser, shows each error next to its field, and remembers the last saved data.
You don't need `useState` for any of this.

Pass a [form data schema](#4-form-data) and a Server Action with the signature `(previous, formData)` that returns an [action result](#5-action-results).
The server still receives the original `FormData`, so always validate and check access there too.

💡 **Example:** An editor for an existing todo.

<!-- prettier-ignore -->
```tsx
"use client";

import { useActionForm } from "nextjs-plus/actions/client";
import { saveTodo } from "./actions";
import { todoOptions, todoSchema } from "./todo-schema";

type Todo = { id: string; title: string; label: "home" | "work"; hours: number | null };

// 💡 Bring your own component
export function EditTodo({ todo }: { todo: Todo }) {
	// 💡 Bind the todo ID to your Server Action
	const save = saveTodo.bind(null, todo.id);
	// 🧩 `todoOptions` reads `hours` the same way the server does
	const form = useActionForm(todoSchema, save, todoOptions);
	// 🧩 The data from the last successful save
	const saved = form.saved ?? todo;

	return (
		// 🧩 Sets the action, event handlers, and `noValidate`
		<form {...form.props}>
			<label>
				Title
				{/* 🧩 Sets `name`, `aria-invalid`, and `aria-describedby` */}
				<input {...form.fieldProps("title")} defaultValue={saved.title} />
			</label>
			<p id={form.errorId("title")} aria-live="polite">
				{form.fieldErrors("title").join(" ")}
			</p>
			<label>
				Estimated hours
				<input {...form.fieldProps("hours")} type="number" step="any" defaultValue={saved.hours ?? ""} />
			</label>
			<p id={form.errorId("hours")} aria-live="polite">
				{form.fieldErrors("hours").join(" ")}
			</p>
			<input type="hidden" name={form.fields.label} value={saved.label} />
			{/* 🧩 Errors that don't belong to a field */}
			<p aria-live="polite">{form.rootErrors.join(" ")}</p>
			<button disabled={form.isPending}>Save changes</button>
			<button type="reset">Reset</button>
			<p role="status">{form.result?.status === "success" && "Saved"}</p>
		</form>
	);
}
```

### 7.1 Validation and messages

Put every rule in Zod, such as `z.string().trim().min(1, "Enter a title.")`.
`form.props` turns off the browser's own validation popups, so your Zod messages are the only ones users see.

Errors appear when the user leaves a field, and for all fields on submit.
While an error is visible, it updates as the user types.
If validation fails, nothing is sent to the server.

| API                        | What it does                                                                             |
| -------------------------- | ---------------------------------------------------------------------------------------- |
| `props`                    | Spread on `<form>`. Sets the action, event handlers, and `noValidate`.                   |
| `fields`                   | Typed [field names](#42-field-rules) for the `name` attribute.                           |
| `fieldProps(name, props?)` | Sets `name`, `aria-invalid`, and `aria-describedby`. Merges your own `aria-describedby`. |
| `errorId(name)`            | The ID for the field's error element.                                                    |
| `fieldError(name)`         | The first visible error, or `undefined`.                                                 |
| `fieldErrors(name)`        | All visible errors for the field.                                                        |
| `rootErrors`               | Errors for the whole form, and errors for fields the schema doesn't know.                |

Server errors for a field stay until the user edits that field.
For number fields, pass the same [`locale` and `nativeNumbers`](#43-options) here and on the server.

### 7.2 Submission and reset

`form.isPending` is `true` while the action runs. Extra submits during that time are ignored.

| Property      | Holds                                                  |
| ------------- | ------------------------------------------------------ |
| `form.result` | The result of the current submission, or `null`.       |
| `form.saved`  | The data from the last `ok(data)`. Starts `undefined`. |

If a save fails, the user's input stays in the form.
If it succeeds, the form resets to its new default values.
So pass the saved data to `defaultValue` in an editor, as in the [todo form](examples/todo-app/app/todos/todo-form.tsx), and keep the empty defaults in a "create" form.
If the editor can switch between records, give it a `key`, such as `<EditTodo key={todo.id} todo={todo} />`.

`reset()` or a reset button clears messages but doesn't cancel a save that is already running.

### 7.3 Native submission

Plan for JavaScript: browser validation, callbacks, and keeping the draft only work after the page loads.
A form in the initial HTML can still post directly to the Server Action, as on the [workspace](examples/todo-app/app/workspace/page.tsx) and [new todo](examples/todo-app/app/todos/new/page.tsx) pages.
In that case, the server's response replaces the page, so return any values the form should show again.

## 8. Cache helpers

With `"use cache"`, each write must refresh every cached read that shows the changed data.
These helpers name cache tags with typed functions, so reads and writes can't drift apart.
They can also check access before every cached read.

Import them from `nextjs-plus/cache` on the server.
To use `"use cache"`, enable [Cache Components](https://nextjs.org/docs/app/api-reference/config/next-config-js/cacheComponents) in `next.config.ts`.

### 8.1 Define tags

Use `tag()` for a fixed tag and `tag(fn)` for a tag that depends on arguments.

💡 **Example:** The todo app tags its examples, each workspace, each filtered list, and each todo.

<!-- prettier-ignore -->
```ts
// app/todos/tags.ts
import { defineCacheTags, tag } from "nextjs-plus/cache";

export const tags = defineCacheTags({
	examples: tag(),
	todos: tag((workspaceId: string) => workspaceId),
	list: tag((workspaceId: string, label: "home" | "work") => [workspaceId, label]),
	todo: tag((workspaceId: string, id: string) => [workspaceId, id]),
});

tags.examples; // "examples"
tags.todos("42"); // "todos:42"
tags.todo("a:b", "c"); // "todo:a%3Ab:c"
```

- Tag names may use letters, digits, `-`, and `_`.
- The function returns a string, a number, or a list of them. Each part is encoded on its own, so tags can't collide.
- A tag can be at most 256 characters long. For long values, use a short ID or a hash.
- Tags aren't secret. Don't put private data in them.

### 8.2 Check access before a cached read

A cached result skips the code inside the function, including any access check.
`gated(guard, query)` runs the guard on every call, even when the result comes from the cache.
The guard gets the same arguments as the query. It should throw, for example with `notFound()`, to deny access.

💡 **Example:** Only members of a workspace can read its todos.

<!-- prettier-ignore -->
```ts
import { notFound } from "next/navigation";
import { cacheTags, gated } from "nextjs-plus/cache";
import { getWorkspace } from "../workspace/store";
import { tags } from "./tags";

// 💡 Bring your own access check. Throw, here with `notFound()`, to deny access.
async function requireAccess(workspaceId: string, viewerId: string) {
	const workspace = await getWorkspace();
	if (workspace?.id !== workspaceId || workspace.userId !== viewerId) notFound();
}

// 💡 Bring your own cached query. Keep it private.
async function readTodo(workspaceId: string, viewerId: string, id: string) {
	"use cache";
	// 🧩 Tag the result so a write can refresh it
	cacheTags(tags.todo(workspaceId, id));
	return loadTodo(workspaceId, viewerId, id);
}

// 🧩 Export only the guarded version
export const queries = {
	todo: gated(requireAccess, readTodo),
};
```

Call `queries.todo` outside any `"use cache"` function, so the guard always runs.
Pass IDs as plain strings or numbers, not objects.
If members see different data, include the viewer ID in the arguments so each gets their own cache entry.

### 8.3 Refresh related views

After a write succeeds, call `updateTags` in the Server Action with every tag that shows the changed data.

💡 **Example:** Save a todo that may have moved to another list.

<!-- prettier-ignore -->
```ts
// 💡 In your Server Action, after the write succeeds
// 🧩 Refresh the todo, its new list, and its old list. `false` is skipped.
updateTags(
	tags.todo(workspaceId, saved.id),
	tags.list(workspaceId, saved.label),
	previous && previous !== saved.label && tags.list(workspaceId, previous),
);
```

| Call                                          | What it does                                                                                                                                                                                                                                   |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `cacheTags(...tags)`                          | Tags the current cached result. Wraps [`cacheTag`](https://nextjs.org/docs/app/api-reference/functions/cacheTag).                                                                                                                              |
| `updateTags(...tags)`                         | The next read waits for fresh data. Wraps [`updateTag`](https://nextjs.org/docs/app/api-reference/functions/updateTag).                                                                                                                        |
| `revalidateTags({ profile: "max" }, ...tags)` | The next read may get old data while Next.js refreshes it. Wraps [`revalidateTag`](https://nextjs.org/docs/app/api-reference/functions/revalidateTag). Use it in [Route Handlers](https://nextjs.org/docs/app/getting-started/route-handlers). |

All three accept only tags from `defineCacheTags`, not plain strings.
They skip `false`, `null`, `undefined`, `""`, and `0`, and remove duplicates.
`cacheTags` accepts at most 128 tags per call. For larger lists, tag the whole collection instead.

## Development

With Node.js 26 and npm, run the [todo app](examples/todo-app/app/todos) from the repository root:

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

| Planned              | Purpose                                                           |
| -------------------- | ----------------------------------------------------------------- |
| Pagination           | Calculate offsets and handle pages that disappear after a delete. |
| Drizzle and Postgres | Turn database constraint errors into field errors.                |
| ESLint plugin        | Flag missing cache tags and exported queries without a guard.     |

## Design principles

We test each public API in the [todo app](examples/todo-app/app) against these rules:

- Build for JavaScript, but keep a no-JavaScript fallback when it is cheap and doesn't change the API.
- Each helper solves a common App Router or React problem and imports only what it needs.
- TypeScript infers types from your code. Filters, forms, and Server Actions can share Zod fields.
- You can always skip a helper and use `searchParams`, `useActionState`, or `"use cache"` directly.
- Unit tests cover behavior, type tests cover inference, and Playwright tests run the packaged library in Next.js.
