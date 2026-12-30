---
"nextjs-plus": minor
---

Pass `{ guard: requireWorkspace }` to `defineFormAction` to check access before server validation. The handler receives the result as `guard`. Throw, redirect, or return an action failure to stop the submission.
