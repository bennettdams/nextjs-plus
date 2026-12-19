# nextjs-plus

Use the same Zod fields to read URL filters, build typed links, validate forms, and report Server Action errors in the Next.js App Router.
Typed cache tags let you refresh the views affected by a write. Each helper works on its own.

## TL;DR

1. **[Search params](#1-search-params)**

   Define query parameters once so the server and client parse them the same way.

   `filters.parse` converts `"2"` to the number `2` and keeps both labels.

   ```ts
   const page = z.coerce.number().int().positive();
   const label = z.enum(["home", "work"]);
   const filters = defineSearchParams({ page: sp.number(page).default(1), labels: sp.list(label) });
   const values = filters.parse({ page: "2", labels: ["home", "work"] });
   ```

2. **[Typed routes](#2-typed-routes)**

   Catch invalid route paths and parameters at compile time with the route types Next.js generates.

   `todo.href` builds a link to todo 42 that keeps the current page and labels.

   ```ts
   const todo = route("/todos/[todoId]", { search: filters });
   todo.href({ todoId: 42 }, values); // "/todos/42?page=2&labels=home&labels=work"
   ```

3. **[Client URL state](#3-client-url-state)**

   Show changes to URL filters in your controls before the server responds.

   `showHome` selects the `home` label and resets the page to 1.

   ```ts
   const { set } = useSearchParamsState(filters);
   const showHome = () => set({ labels: ["home"], page: null }, { history: "push" });
   ```

4. **[Form data](#4-form-data)**

   Use Zod keys as stable form field names and validate `FormData` without losing repeated values.

   `parseFormData` keeps repeated labels and rejects duplicate page numbers.

   ```ts
   const schema = z.object({ page: page.nullable(), labels: z.array(label).default([]) });
   const result = parseFormData(schema, formData);
   if (result.success) set(result.data);
   ```

5. **[Action results](#5-action-results)**

   Return typed Server Action results so your UI can match errors to form fields.

   The action returns the saved intent or Zod messages with their field paths.

   ```ts
   const result = parseFormData(changeWithAuthor, formData, {
     extra: { authorId: workspace.userId },
   });
   if (!result.success) return fail.fromSchema(result.error);
   // Check ownership and save the change.
   return ok({ intent: result.data.intent });
   ```

6. **[Action callbacks](#6-action-callbacks)**

   Run a callback once per action result, even if the form disappears.

   `save` shows "Completed" or "Deleted" on success and clears the notice on error.

   ```ts
   const save = withCallbacks(changeTodo, {
     onSuccess: ({ intent }) => notify(intent === "complete" ? "Completed" : "Deleted"),
     onError: () => notify(""),
   });
   const [result, action, pending] = useActionState(save, null);
   ```

7. **[Action forms](#7-action-forms)**

   Show Zod errors first and keep the last successful save without storing form state in your component.

   ```tsx
   const form = useActionForm(todoSchema, createTodo);
   <form {...form.props}>
     <input type="hidden" name={form.fields.label} value="home" />
     <input {...form.fieldProps("title")} aria-label="Title" required />
     <p id={form.errorId("title")} aria-live="polite">
       {form.fieldErrors("title").join(" ")}
     </p>
     <button disabled={form.isPending}>Create todo</button>
     <p role="status">{form.result?.status === "success" && "Saved"}</p>
   </form>;
   ```

8. **[Cache helpers](#8-cache-helpers)**

   Use short IDs to refresh a list and a detail view when a Server Action creates a todo.

   ```ts
   const tags = defineCacheTags({
     list: tag((workspaceId: string, label: "home" | "work") => [workspaceId, label]),
     todo: tag((workspaceId: string, id: string) => [workspaceId, id]),
   });
   updateTags(tags.list(workspaceId, saved.label), tags.todo(workspaceId, saved.id));
   ```

## Requirements

The prototype requires Next.js 16 except [16.0.11](#22-path-parameters), React 19, and Zod `^4.4.0`.
Client features require JavaScript.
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
- `sp.number` converts text to a JavaScript number before validation. Use `sp.string` for exact digits, including large IDs.

</details>

## 2. Typed routes

With `route(path, options?)`, TypeScript checks paths against the page and Route Handler types that Next.js generates.
Without options, a route exposes only `href`. The `search` option adds query arguments and enables `parseSearchParams`.

<!-- prettier-ignore -->
```ts
// app/routes.ts
import { route } from "nextjs-plus/routes";
import { filters } from "./todos/filters";

export const routes = {
	todos: route("/todos", { search: filters }),
	newTodo: route("/todos/new"),
	todo: route("/todos/[todoId]", { search: filters }),
	todoApi: route("/api/todos/[todoId]", { search: filters }),
};

routes.todo.href({ todoId: "Buy milk" }, { page: 1, labels: ["home"] });
// "/todos/Buy%20milk?labels=home"
```

### 2.1 Links and requests

| Call                                                                 | Result                                                                                                  |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `routes.todos.href(search?)`                                         | Returns a Next.js `Route` for the list.                                                                 |
| `routes.todo.href(params, search?)`                                  | Encodes the path parameters and appends the filters you supply.                                         |
| `await routes.todo.parseSearchParams(props, options?)`               | Reads `props.searchParams` on a [page](e2e/app/app/todos/%5BtodoId%5D/page.tsx).                        |
| `await routes.todoApi.parseSearchParams(request, context, options?)` | Reads `request.nextUrl.searchParams` in a [Route Handler](e2e/app/app/api/todos/%5BtodoId%5D/route.ts). |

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

Use a stable schema key for the HTML `name` attribute. Keep the visible label separate so you can translate it or split it across lines.

<!-- prettier-ignore -->
```tsx
const fields = formFields(z.object({ deliveryInstructions: z.string().optional() }));

<label>
	Delivery instructions
	<textarea name={fields.deliveryInstructions} />
</label>
```

Avoid line breaks and percent escapes such as `%22` in field names. A multipart submission can change those characters, so the server may treat an optional field as missing. Users can still enter multiple lines in the text area.

| Input           | Result                                                                                                             |
| --------------- | ------------------------------------------------------------------------------------------------------------------ |
| Missing control | Zod applies the field's optional or default rules.                                                                 |
| Empty text      | Strings keep `""`. A blank number, date, or boolean becomes `null` if nullable. Otherwise the scalar stays absent. |
| Repeated name   | Arrays keep every value in order. A repeated scalar fails, even if the values match.                               |
| Checkbox        | `on` and `true` mean true. `false` means false. Unchecked boxes submit nothing. Blank required array items fail.   |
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
- Numeric fields use JavaScript numbers. For example, `"9007199254740993"` rounds to `9007199254740992` before Zod runs. Use `z.string()` to validate exact digits.
- Unknown keys in `extra` or `nativeNumbers` throw a `TypeError`. Each field in `nativeNumbers` must accept a number or an array of numbers.
- Pass `extra` as a plain object with its own string keys. For a session object, pass `{ authorId: session.userId }`. The parser rejects class instances and symbol keys.

</details>

## 5. Action results

Import `ok` and `fail` from `nextjs-plus/actions` on the server.
The [shared schema](e2e/app/app/todos/todo-schema.ts) defines the button fields. The action adds the author ID on the server.
The [todo buttons](e2e/app/app/todos/todo-buttons.tsx) use React's `useActionState` to read the result of the [Server Action](e2e/app/app/todos/actions.ts).
This example refreshes both paths. The todo app uses [cache tags](#83-refresh-related-views) to refresh only the affected lists and todo.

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

const changeWithAuthor = changeSchema.extend({ authorId: z.uuid() });

export async function changeTodo(_previous: unknown, form: FormData) {
	const workspace = await getWorkspace();
	if (!workspace) return fail.root("Open a workspace first.");
	if (!(form instanceof FormData)) return fail.root("Invalid submission.");

	const result = parseFormData(changeWithAuthor, form, { extra: { authorId: workspace.userId } });
	if (!result.success) return fail.fromSchema(result.error);

	const { todoId, authorId, intent } = result.data;
	const todo = workspace.todos.find((item) => item.id === todoId && item.authorId === authorId);
	if (!todo) return fail.root("Todo unavailable.");

	if (intent === "complete") {
		todo.status = "done";
	} else {
		workspace.todos = workspace.todos.filter((item) => item !== todo);
	}
	revalidatePath(routes.todos.href());
	revalidatePath(routes.todo.href({ todoId }));
	return ok({ intent });
}
```

### 5.1 Success and failure

Check `result.status` before reading the result.
On `"success"`, `result.data` has the type you passed to `ok`.
On `"error"`, `result.issues` contains at least one `{ path, message }` pair.

| Call                                                    | Result                                                                                                            |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `ok({ intent })`                                        | Returns the submitted intent in `data.intent`.                                                                    |
| `fail.root("Todo unavailable.")`                        | Returns a message with an empty path.                                                                             |
| `fail.fields({ title: ["Too short", "Already used"] })` | Returns two messages at `["title"]`. Pass an array of root messages as the second argument to include both kinds. |
| `fail.fromSchema(error)`                                | Copies Zod messages and paths in order, including nested paths such as `["items", 2, "name"]`.                    |

An empty failure or a blank message throws a `TypeError`.
Show issues that have no matching control in a form summary. Paths with symbols or unsafe numbers become root errors.

### 5.2 What reaches the client

Return only data and messages the viewer can see. `fail.fromSchema` drops raw issue inputs but keeps message text.
Let unexpected errors and redirects propagate.

The [workspace form](e2e/app/app/workspace/page.tsx) works before hydration and with JavaScript disabled.
After a failed submission, its [action](e2e/app/app/workspace/actions.ts) returns only the original name alongside the failure.
The result helpers never copy form entries automatically.

## 6. Action callbacks

Use `withCallbacks(action, callbacks)` in a Client Component for one-time work such as closing a dialog or showing a notice.
For inline errors and pending indicators, render the state that [`useActionState`](https://react.dev/reference/react/useActionState) returns.

<!-- prettier-ignore -->
```tsx
// app/todos/delete-button.tsx
"use client";

import { withCallbacks } from "nextjs-plus/actions/client";
import { useActionState } from "react";
import { changeTodo } from "./actions";
import { changeFields } from "./todo-schema";

export function DeleteButton({ id, notify }: { id: string; notify: (text: string) => void }) {
	const [result, action, pending] = useActionState(
		withCallbacks(changeTodo, {
			onSuccess: () => notify("Todo deleted"),
			onError: () => notify(""),
		}),
		null,
	);

	return (
		<form action={action}>
			<input type="hidden" name={changeFields.todoId} value={id} />
			<button name={changeFields.intent} value="delete" disabled={pending}>Delete</button>
			{result?.status === "error" && <p role="alert">{result.issues[0].message}</p>}
		</form>
	);
}
```

### 6.1 Callback timing

Wrap the async action you pass to React. You can also call the wrapped function directly.
It forwards every argument, awaits the matching callback, and returns the original result.

| Action outcome                                   | Callback                                                         |
| ------------------------------------------------ | ---------------------------------------------------------------- |
| `ok(data)`                                       | `onSuccess(data)` receives the inferred payload.                 |
| `fail.root`, `fail.fields`, or `fail.fromSchema` | `onError(result)` receives the full failure, including `issues`. |
| Throw or rejection                               | The error propagates. Neither callback runs.                     |

Each callback is optional. Two identical submissions each trigger their own callback. Rerenders trigger none.
If a callback throws or rejects, the wrapped action rejects even if the server already saved the change.

### 6.2 Native submission

The [todo buttons](e2e/app/app/todos/todo-buttons.tsx) use callbacks to update a notice outside the row.
Callbacks require JavaScript. For an optional [native form submission](#73-native-submission), pass the Server Action directly to `useActionState` or `useActionForm`.

## 7. Action forms

Use `useActionForm(schema, action, options?)` in a Client Component.
Pass a [form data schema](#4-form-data) and a Server Action that accepts `(previous, formData)` and returns an [action result](#5-action-results).
The hook sends the original `FormData` to the action. Check access and validate the submission on the server.

The browser holds the draft. The hook tracks validation errors, the current result, and the last successful save.
You can render all three without `useState` or callbacks.

This editor starts with `todo`. After [`saveTodo`](e2e/app/app/todos/actions.ts) returns `ok(data)`, `form.saved` holds `data`.
If the server trims spaces from the title, **Reset** restores the trimmed title.

<!-- prettier-ignore -->
```tsx
"use client";

import { useActionForm } from "nextjs-plus/actions/client";
import { saveTodo } from "./actions";
import { todoOptions, todoSchema } from "./todo-schema";

type Todo = { id: string; title: string; label: "home" | "work"; hours: number | null };

export function EditTodo({ todo }: { todo: Todo }) {
	const save = saveTodo.bind(null, todo.id);
	const form = useActionForm(todoSchema, save, todoOptions);
	const saved = form.saved ?? todo;

	return (
		<form {...form.props}>
			<label>
				Title
				<input {...form.fieldProps("title")} required defaultValue={saved.title} />
			</label>
			<p id={form.errorId("title")} aria-live="polite" style={{ minHeight: "1lh" }}>
				{form.fieldErrors("title").join(" ")}
			</p>
			<label>
				Estimated hours
				<input {...form.fieldProps("hours")} type="number" step="any"
					defaultValue={saved.hours ?? ""} />
			</label>
			<p id={form.errorId("hours")} aria-live="polite" style={{ minHeight: "1lh" }}>
				{form.fieldErrors("hours").join(" ")}
			</p>
			<input type="hidden" name={form.fields.label} value={saved.label} />
			<p aria-live="polite">{form.rootErrors.join(" ")}</p>
			<button disabled={form.isPending}>Save changes</button>
			<button type="reset">Reset</button>
			<p role="status">{form.result?.status === "success" && "Saved"}</p>
		</form>
	);
}
```

### 7.1 Validation and messages

**Zod messages come first.** Keep `noValidate` from `form.props` so the browser cannot interrupt submission with its own `required` or `min` message.
Define those rules in Zod even if the input has the matching HTML attributes.
For example, `z.string().trim().min(1, "Enter a title.")` rejects blank text.
`z.string()` alone accepts an empty string.

The hook checks the whole form when you leave a field. It shows errors for fields you have left.
While an error is visible, edits recheck the form. Submit shows every field's messages.
The hook runs Zod even when another field fails [decoding](#43-options). Use `fieldErrors` to display all messages in order.
If validation fails, the hook skips the request and both [action callbacks](#6-action-callbacks).

A browser can report an unfinished number such as `-` as an empty string.
If Zod accepts the empty value, the hook checks `validity.badInput` and shows the browser's message for that field.
Deleting the number still clears a nullable value. Other HTML constraints alone do not block the hook.

| API                        | Behavior                                                                                                              |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `props`                    | Spread on the form to set its action, ref, event handlers, and `noValidate`.                                          |
| `fields`                   | Gives you the [field names](#42-field-rules) for native controls.                                                     |
| `fieldProps(name, props?)` | Sets `name`, `aria-invalid`, and `aria-describedby`. Pass `{ "aria-describedby": "title-help" }` to keep a help link. |
| `errorId(name)`            | Returns the ID for the field's error message, unique to this form.                                                    |
| `fieldError(name)`         | Returns the first visible message or `undefined`.                                                                     |
| `fieldErrors(name)`        | Returns all visible messages for the field, including nested issues.                                                  |
| `rootErrors`               | Lists form errors and issues whose paths have no matching schema field.                                               |

Server field errors stay visible until the user edits that field. Server root errors stay until the next submit or reset.
For numeric inputs, pass the same [`locale` and `nativeNumbers`](#43-options) on both sides.

### 7.2 Submission and reset

`form.isPending` stays true while the action runs. The hook ignores repeat submissions during that time.

| Property      | What to use it for                        | After a failed save or reset                                            |
| ------------- | ----------------------------------------- | ----------------------------------------------------------------------- |
| `form.result` | Show feedback for the current submission. | Holds the server error. A local rejection or reset clears it to `null`. |
| `form.saved`  | Read the data from the last `ok(data)`.   | Keeps the last successful data. It starts as `undefined`.               |

During a request, `form.result` is `null` and `form.saved` keeps its previous value.
Use [callbacks](#6-action-callbacks) for one-time work such as closing a dialog.

A failed save leaves the draft in place. On success, the hook resets the controls after React applies the new defaults.
For an editor, pass the saved fields to `defaultValue` and `defaultChecked`, as in the [todo form](e2e/app/app/todos/todo-form.tsx).
If the editor can switch records, render `<EditTodo key={todo.id} todo={todo} />` to start each record with its own defaults.
For a creation form, keep the initial defaults to start a fresh record after each save.

`reset()` and a reset button clear feedback. Neither cancels a save in progress.
If you click **Reset** during a save, the form first shows the previous defaults. When the save finishes, the saved values become the new defaults.
Newer edits stay visible until the next reset. The hook hides stale server errors for fields you changed.

### 7.3 Native submission

Plan for JavaScript. Client validation, callbacks, and draft protection run after hydration.
A form that appears in the initial HTML can still post directly to a Server Action. The optional `permalink` goes to `useActionState`.
The [workspace](e2e/app/app/workspace/page.tsx) and [new todo](e2e/app/app/todos/new/page.tsx) pages support direct posts.
The example list and edit pages need JavaScript to reveal their content.

For a native POST, return only fields that are safe to display. The [todo action](e2e/app/app/todos/actions.ts) returns the draft alongside a failure.
If you need to preserve incomplete numbers without JavaScript, use `type="text"` and `inputMode="decimal"` so the server receives the original text.

## 8. Cache helpers

Import the helpers from `nextjs-plus/cache` on the server.
Enable [Cache Components](https://nextjs.org/docs/app/api-reference/config/next-config-js/cacheComponents) in `next.config.ts` to use `"use cache"`.

### 8.1 Define tags

Use `tag()` for a fixed name and `tag(fn)` when the name depends on arguments.
The function returns a string, a finite number, or a nonempty tuple of those values.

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
tags.todo("a", "b:c"); // "todo:a:b%3Ac"
```

Pass a plain object to `defineCacheTags`. Tag names accept `A-Z`, `a-z`, `0-9`, `-`, and `_`.
For a tag named `__proto__`, use the computed key `["__proto__"]`.
Pass raw values. The builder encodes each part separately and rejects empty names, strings, and tuples.
A number and its string form produce the same tag. Keep secrets out of tags.

The builder throws `RangeError` if a tag exceeds 256 characters after encoding, including the name and separators.
Use a bounded ID or a digest of the full identity for long values. Truncating a value can make two tags collide.
If user input determines a tag, build it before committing the write. Invalidate it only after the write succeeds.

### 8.2 Check access before a cached read

`gated(guard, query)` passes the query arguments to the guard on every call, including cache hits.
The guard can ignore trailing arguments or take none. It must throw to deny access and return nothing on success.
The wrapper waits for the guard and propagates errors and redirects.

<!-- prettier-ignore -->
```ts
import { notFound } from "next/navigation";
import { cacheTags, gated } from "nextjs-plus/cache";
import { getWorkspace } from "../workspace/store";
import { tags } from "./tags";

async function requireAccess(workspaceId: string, viewerId: string) {
	const workspace = await getWorkspace();
	if (workspace?.id !== workspaceId || workspace.userId !== viewerId) notFound();
}

async function readTodo(workspaceId: string, viewerId: string, id: string) {
	"use cache";
	cacheTags(tags.todo(workspaceId, id));
	return loadTodo(workspaceId, viewerId, id);
}

export const queries = {
	todo: gated(requireAccess, readTodo),
};
```

Keep `readTodo` private. Call `queries.todo` outside any `"use cache"` scope so a cached caller cannot skip the guard.
Read the session outside the cache and check that the viewer can access the requested workspace.
Pass IDs as primitive values. If you pass an object, the guard and query share that reference.
Changing it while the guard runs can make the query read a different resource.
The [workspace store](e2e/app/app/workspace/store.ts) uses the same guard for lists and individual todos.

Next.js uses the [cached function's arguments](https://nextjs.org/docs/app/api-reference/directives/use-cache#cache-keys) to distinguish results.
Include the viewer ID if two members see different data. Both results can share a tag so one edit refreshes both.

### 8.3 Refresh related views

Call `updateTags` in a Server Action after the write succeeds.
Attach `tags.list(workspaceId, label)` to each filtered list. For a combined list, attach both label tags as the [todo app](e2e/app/app/workspace/store.ts) does.
If you use `tags.todos(workspaceId)` for the combined list instead, include that tag in every update too.
For a move, save the old label before the write. Use the committed todo to identify the new list.

<!-- prettier-ignore -->
```ts
updateTags(
	tags.todo(workspaceId, saved.id),
	tags.list(workspaceId, saved.label),
	previous && previous !== saved.label && tags.list(workspaceId, previous),
);
```

| Call                                          | Effect                                                                                                                                                                   |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `cacheTags(...tags)`                          | Attaches the tags to the current cached result in one [`cacheTag`](https://nextjs.org/docs/app/api-reference/functions/cacheTag) call.                                   |
| `updateTags(...tags)`                         | Calls [`updateTag`](https://nextjs.org/docs/app/api-reference/functions/updateTag) for each tag. The next read waits for fresh data.                                     |
| `revalidateTags({ profile: "max" }, ...tags)` | Calls [`revalidateTag`](https://nextjs.org/docs/app/api-reference/functions/revalidateTag) for each tag. The next visit can serve stale data while Next.js refreshes it. |

In a [Route Handler](e2e/app/app/api/todos/route.ts), use `revalidateTags` with a profile name.
For immediate expiration, pass `{ profile: { expire: 0 } }`.

All three helpers accept tags from `defineCacheTags`. TypeScript rejects plain strings.
Each call skips `false`, `null`, `undefined`, `""`, and `0`, removes duplicates, and skips empty batches.
In development, the helpers warn about duplicates.
`cacheTags` throws `RangeError` before registering any tags if a call contains more than 128 distinct tags.
For a list that can grow beyond this limit, tag the collection and refresh it on every relevant write.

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

Choose **New workspace** to try **Complete** and **Delete** on a private copy of the list.
Choose **New todo** to add an item. Open its title to rename it, estimate hours, or move it to another list.
The example keeps each workspace in server memory for one hour or until the server restarts.

After library changes, run `npm run e2e:prepare` again to refresh the packed copy.
The [contributor guide](CONTRIBUTING.md) covers tests, supported versions, and releases.

## Roadmap

| Planned API          | Purpose                                                              |
| -------------------- | -------------------------------------------------------------------- |
| Pagination           | Calculate offsets and handle pages that disappear after a deletion.  |
| Drizzle and Postgres | Map constraint violations to field errors.                           |
| ESLint plugin        | Flag missing cache tags and accidental exports of unguarded queries. |

## Design principles

We review each public API in the [todo app](e2e/app/app) against these criteria.

- Design client features for JavaScript. Keep native fallbacks when they need little code and no changes to the public API.
- Each helper solves a recurring App Router or React problem and imports only the dependencies it needs.
- TypeScript infers types from application code. Filters, forms, and Server Actions can share Zod fields.
- Callers can override defaults and use `searchParams`, `useActionState`, and `"use cache"` directly.
- Unit tests cover behavior. Type tests check inference and invalid calls. Playwright tests exercise the packaged library in Next.js.
