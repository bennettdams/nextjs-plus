---
"nextjs-plus": patch
---

Keep the same `useSearchParamsState().values` object across renders while the definition and query stay the same. A widget that stops its own programmatic input event no longer prevents `useActionForm` from resetting after a successful save.

TypeScript now flags unsupported fields such as nested objects and unions in `defineFormAction`, `useActionForm`, and `parseFormData`. The parser still accepts those fields through `extra`, where Zod validates them directly.
