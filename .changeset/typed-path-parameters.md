---
"nextjs-plus": minor
---

`param` replaces `sp` and defines both search and path parameters. The `sp` export is removed. Rename it in your imports and field definitions, for example from `sp.string()` to `param.string()`. The field helpers work the same way. The new `ParamField` type names a field, so packages that emit declarations can export shared fields. Schemas can now rewrite text in any way that a second run leaves unchanged, such as `z.string().normalize()`. Before, reading such a value threw a `TypeError`.

Pass `params` to `route()` to validate outgoing links and read typed values with `parseParams()` in pages and Route Handlers. Each field checks one segment, including each item in a catch-all path. Path numbers reject integers outside the safe range. Routes without `params` keep their existing behavior.
