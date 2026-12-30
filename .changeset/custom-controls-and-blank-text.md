---
"nextjs-plus": minor
---

Forms handle optional text and custom controls with less code.

**New**

- After a failed submit, `useActionForm` focuses the first field the user can fix. If no invalid field can take focus, it scrolls to the first message.
- `form.validateField("rating")` checks a custom control, such as a slider with a hidden input. Call it next to your state update when the user changes the value.
- `ok`, `fail`, `ActionResult`, and `ActionFailure` no longer require server code, so client code can return the same results as a Server Action.

**Changed**

- Import shared helpers and their types from `nextjs-plus`. `nextjs-plus/server` and `nextjs-plus/client` no longer export them. This affects `ok`, `fail`, `param`, `route`, `defineSearchParams`, `formFields`, and `parseFormData`.

  ```ts
  import { ok } from "nextjs-plus";
  import { defineFormAction } from "nextjs-plus/server";
  ```

- Blank text becomes `null` if the field is nullable, as it already did for numbers, dates, and booleans. For example, `z.url().nullable()` now accepts a blank input. If your code expects `""` from a nullable text field, check for `null` instead. Fields that aren't nullable still get `""`, and missing fields still follow the schema's `optional` or `default` rule.
- `form.hiddenProps` accepts `null` for nullable text.
