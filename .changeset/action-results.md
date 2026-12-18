---
"nextjs-plus": minor
---

Use `ok` and `fail` from `nextjs-plus/actions` in Server Actions. Return typed
data on success or one or more error messages with their field paths.
`fail.fromSchema` keeps nested Zod paths and root errors together.

In Client Components, use `withCallbacks` from `nextjs-plus/actions/client`
to run `onSuccess(data)` or `onError(result)` once per returned action result.
