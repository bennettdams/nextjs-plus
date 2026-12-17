# nextjs-plus

A collection of composable, type-safe building blocks for the Next.js App Router.
**Search params are available in the prototype.** The remaining features are planned.

1. **[Search params](#1-search-params)** — Reuse your existing Zod schemas to read filters and build typed links.
2. **[Client URL state](features-nextjs-plus.md#client-state)** — Update filters optimistically and debounce searches.
3. **[Typed routes](features-nextjs-plus.md#routes)** — Catch broken links at compile time and correct invalid filters.
4. **[Cache tags](features-nextjs-plus.md#cache-tags) and [gated queries](features-nextjs-plus.md#gated-queries)** — Invalidate related data and check access on every read.
5. **[Server Actions](features-nextjs-plus.md#actions-and-forms)** — Handle typed results and errors consistently across forms and buttons.
6. **[Forms](features-nextjs-plus.md#submission) and [form data](features-nextjs-plus.md#form-data)** — Share validation with the server and keep edits after failed submissions.
7. **[Pagination](features-nextjs-plus.md#pagination)** — Calculate offsets and handle pages that disappear after a deletion.
8. **[Drizzle and Postgres](features-nextjs-plus.md#database-errors)** — Turn constraint violations into field errors.
9. **[ESLint plugin](features-nextjs-plus.md#later)** — Flag missing cache tags and accidental exports of unguarded queries.

Targets Next.js 16, React 19 and Zod 4.
[Try the todo app](#development) or [see what's planned](#roadmap).

## 1. Search params

Use your Zod schemas to read [search params](#1-search-params) and build
typed links in the Next.js App Router. Server Components and Client
Components can share the same filter definition.

Import the helpers and types from `nextjs-plus/search-params`.

- `defineSearchParams(fields)` creates a filter definition like `todoParams` below.
- [`sp.string()`, `sp.enum(choices)`, `sp.number()`, `sp.boolean()`, `sp.date()` and `sp.list(itemSchema)`](#15-field-reference)
  specify how to read and write each field.
- `field.default(value)` sets and validates a fallback for missing, empty or invalid input.
- `todoParams.parse(input, options?)` reads typed values from the page's `searchParams` or `useSearchParams()`.
- `todoParams.serialize(values)` validates the fields you supply and returns a new `URLSearchParams`.
- `todoParams.keys` contains typed field names for form inputs.
- `todoParams.defaults` returns a frozen snapshot of the values for a form reset.
- `InferSearchParams<typeof todoParams>` is the TypeScript type of the parsed values.

### 1.1 Bring your own Zod schemas

Reuse the `status` field from your Server Action in your filters. When you
add a status to the enum, the action and the links both accept it.

```ts
// app/todos/schema.ts
import { z } from "zod";

export const updateTodoSchema = z.object({
  status: z.enum(["open", "done"]),
});
```

```ts
// app/todos/filters.ts
import { defineSearchParams, sp, type InferSearchParams } from "nextjs-plus/search-params";
import { z } from "zod";
import { updateTodoSchema } from "./schema";

export const todoParams = defineSearchParams({
  status: sp.string(updateTodoSchema.shape.status),
  page: sp.number(z.number().int().positive()).default(1),
  labels: sp.list(z.enum(["home", "work"])),
});

export type TodoFilters = InferSearchParams<typeof todoParams>;
```

`sp.number()` converts `"2"` to `2` before Zod checks that it's a positive
integer.

Use a synchronous string, enum, literal, number, boolean or date schema that
matches the helper. You can use refinements and brands. Let TypeScript infer
the schema type so it can check which kind you passed.

For a fixed set of strings, use `z.enum`. TypeScript rejects `z.union`, pipes
and `.transform()` in field definitions. In JavaScript, the helper throws a
`TypeError` when you define the field. Async refinements fail when you
validate a value.

### 1.2 Read filters and build links

Pass the page's `searchParams` promise to `parse`. To keep the current filters
in a link, spread the parsed values into `serialize` and override the fields
you want to change.

```tsx
// app/todos/page.tsx
import Link from "next/link";
import { Suspense } from "react";
import { todoParams } from "./filters";

async function TodoLinks({ searchParams }: PageProps<"/todos">) {
  const filters = await todoParams.parse(searchParams);
  const done = todoParams.serialize({ ...filters, status: "done", page: 1 });
  const next =
    filters.page < Number.MAX_SAFE_INTEGER
      ? todoParams.serialize({ ...filters, page: filters.page + 1 })
      : null;

  return (
    <nav>
      {next && <Link href={`/todos?${next}`}>Next page</Link>}
      <Link href={`/todos?${done}`}>Done</Link>
    </nav>
  );
}

export default function Page(props: PageProps<"/todos">) {
  return (
    <Suspense fallback={<p>Loading filters…</p>}>
      <TodoLinks {...props} />
    </Suspense>
  );
}
```

At `/todos?status=open&page=2&labels=home&labels=work`, `filters.page` is the
number `2` and `filters.labels` is `["home", "work"]`. Both links keep the labels.

| Link      | URL                                                 |
| --------- | --------------------------------------------------- |
| Next page | `/todos?status=open&page=3&labels=home&labels=work` |
| Done      | `/todos?status=done&labels=home&labels=work`        |

The Done link resets the page to 1. `serialize` omits `page=1` because 1 is
the default. It includes only declared fields. If you need unrelated keys
such as `utm_source`, copy them into the new URL yourself.

### 1.3 Read the same filters in a Client Component

`useSearchParams()` returns the current query, so `parse` returns the
filters without `await`.

```tsx
"use client";

import { useSearchParams } from "next/navigation";
import { todoParams } from "./filters";

export function ActiveLabels() {
  const { labels } = todoParams.parse(useSearchParams());
  return <p>Labels: {labels?.join(", ") ?? "All"}</p>;
}
```

#### When to reset a form

You don't need a React `key` to use `parse` or `serialize`. For an uncontrolled
input, `defaultValue` sets the initial value. If you enter `0` on page 1
and switch to Done, a key based on the page number stays at 1. The input
still shows `0`.

The [todo app](e2e/app/app/todos/page.tsx) sets `key={JSON.stringify(values)}`
on `StatusFilter` so React resets the input and its error whenever a filter
changes. Omit the key to keep edits while the control stays mounted.

### 1.4 Invalid links and invalid writes

When a link contains an invalid value, `parse` uses the field's default or
`null` and keeps the other filters. When you build a link, `serialize` throws
a `ZodError` for invalid values.

```ts
todoParams.parse({ status: "open", page: "0" });
// { status: "open", page: 1, labels: null }

todoParams.serialize({ status: "open", page: 0 });
// Throws a ZodError at ["page"]
```

Use `parse(input, { onInvalid: "throw" })` to collect all invalid fields in
one `ZodError`. Each issue identifies the field and, for a list item, its
index. Missing and empty fields still use their defaults.

### 1.5 Field reference

| Helper                      | Behavior                                                                               |
| --------------------------- | -------------------------------------------------------------------------------------- |
| `sp.string()`               | Preserves spaces, including trailing spaces.                                           |
| `sp.enum(["open", "done"])` | Accepts only the listed choices. TypeScript infers `"open" \| "done"`.                 |
| `sp.number()`               | Accepts finite decimals such as `-1.5`. Rejects whitespace, leading `+` and exponents. |
| `sp.boolean()`              | Accepts only `true` and `false`.                                                       |
| `sp.date()`                 | Reads ISO timestamps with a time zone and writes UTC.                                  |
| `sp.list(z.string())`       | Keeps repeated values in order, including duplicates. Commas are part of the text.     |

**Repeated keys.** Scalar fields use the first value, even if it's empty.
A single `labels=` uses the fallback. In `labels=home&labels=`, the empty
item invalidates the whole list. Strict mode reports `["labels", 1]`.

**Dates.** Include `Z` or a numeric offset. Seconds are optional.
Both `2026-03-01T10:00Z` and `2026-03-01T10:00:00Z` serialize as
`2026-03-01T10:00:00.000Z`. In a URL, write `+01:00` as `%2B01:00`.
With `URLSearchParams.set()`, pass the literal `+`.

**Numbers.** `sp.number()` converts decimals to JavaScript numbers before
validation. Use a string schema for identifiers or decimals that require
exact precision.

**Field names and text.** Use well-formed Unicode. For a query key named
`__proto__`, use the computed property `["__proto__"]` in an object.

#### Defaults and clearing

Use `null` to clear any field. For example, `todoParams.serialize({ page: null })`
omits `page`. The next read returns its default, `1`. A missing field without
a default reads as `null`.

`serialize` also omits values that equal their defaults. It treats `""` and
`[]` as clear operations before checking the field type. In JavaScript,
even `{ page: [] }` clears the page. TypeScript rejects that mismatch.
An explicit `undefined` or a list with an empty item such as `[""]` throws
a `ZodError`.

For an empty search box, use `sp.string().default("")`. If you supply a
schema, even `sp.string(z.string()).default("")` throws. Use nonempty enum
choices because `parse` treats an empty choice as missing.

#### Normalize before validating

`sp.string()` preserves the last space in `"what is a "` so the user can
type the next word. If you want to trim text or change its case, do that
in Zod before you check the length. The same order matters for list items
and defaults.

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

The library runs each validator once per value. Make sure your schema
accepts its own output unchanged. For example, `z.string().min(2).trim()`
counts the spaces in `" a "` before trimming. The resulting `q=a` fails the
length check on the next read. Avoid custom overwrites.

<details>
<summary>Migrating from the initial prototype</summary>

- Replace `.empty` with `.defaults` and `onInvalid: "null"` with `onInvalid: "fallback"`.
- Replace comma-separated lists with repeated keys.
- Use `await` only when you pass a promise to `parse`.
- Handle validation errors before you navigate.

</details>

## Roadmap

| Area                                                                                                        | Planned behavior                                                           |
| ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| [Client URL state](features-nextjs-plus.md#client-state)                                                    | Show filter changes before navigation finishes and debounce searches.      |
| [Typed routes](features-nextjs-plus.md#routes)                                                              | Catch broken links at compile time and correct invalid filters.            |
| [Cache tags](features-nextjs-plus.md#cache-tags) and [gated queries](features-nextjs-plus.md#gated-queries) | Invalidate related data and check access on every read.                    |
| [Server Actions](features-nextjs-plus.md#actions-and-forms)                                                 | Handle typed results and errors the same way in forms and buttons.         |
| [Forms](features-nextjs-plus.md#submission) and [form data](features-nextjs-plus.md#form-data)              | Share validation with the server and keep edits after a failed submission. |
| [Pagination](features-nextjs-plus.md#pagination)                                                            | Calculate offsets and handle pages that disappear after a deletion.        |
| [Drizzle and Postgres](features-nextjs-plus.md#database-errors)                                             | Map constraint violations to field errors.                                 |
| [ESLint plugin](features-nextjs-plus.md#later)                                                              | Flag missing cache tags and accidental exports of unguarded queries.       |

## Design principles

- Infer types from the app's code so callers rarely need explicit type arguments.
- Reuse the same Zod fields in URL filters, forms and Server Actions.
- Let apps use each helper independently. Keep dependencies and exports to
  the minimum each helper needs.
- Choose a default for common cases and let the caller override it. For
  example, `parse` can recover from invalid filters or throw a `ZodError`.
- Keep Next.js and React APIs such as `searchParams`, `useActionState` and
  `"use cache"` visible in application code.
- Add a public helper only for a recurring App Router or React problem.
  Keep general utilities internal.
- Test React and Next.js behavior with Playwright against a running app
  that uses the packaged library. Use unit tests for isolated logic and
  type tests for inference and invalid calls.

## Development

To run the [todo app](e2e/app/app/todos), use Node.js 26 and npm at the
repository root.

```sh
npm ci
npm run e2e:prepare
npm run dev -w e2e/app
```

Open [the filtered list](http://localhost:3000/todos?status=open&page=2&labels=home&labels=work)
and select **Done**. The page resets to 1 and both labels stay in the URL.

See [Contributing](CONTRIBUTING.md) for tests and releases. The
[feature brief](features-nextjs-plus.md) describes the proposed APIs.
The [implementation plan](IMPLEMENTATION.md) tracks progress.
