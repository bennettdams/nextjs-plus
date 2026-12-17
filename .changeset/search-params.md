---
"nextjs-plus": minor
---

Parse resolved search params synchronously and keep promise support for Next.js
pages. Use validated field defaults and repeated URL keys for lists. Replace
`.empty` with `.defaults` and `onInvalid: "null"` with `"fallback"`. Invalid
writes now throw a Zod error.

Accept zoned timestamps with or without seconds and keep writing UTC.
TypeScript now flags unsupported schemas such as unions and pipes when
defining fields.

Replace `sp.enum(choices)` with `sp.string(z.enum(choices))` for a single
value. Use `sp.list(z.enum(choices))` for repeated values.
