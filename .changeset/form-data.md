---
"nextjs-plus": minor
---

Use `formFields` and `parseFormData` from `nextjs-plus/form-data` to name
controls and validate native submissions with a Zod object on the client
or server. Read repeated values in order, parse localized decimals, and
reject duplicate scalar fields and collisions with server values.

Upgrade to Zod `^4.4.0`. Zod now rejects missing required object keys even
when coercion produces a value. You can reuse `z.coerce.number()` directly
in `sp.number()` without specifying a TypeScript input type.
