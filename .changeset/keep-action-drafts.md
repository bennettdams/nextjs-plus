---
"nextjs-plus": minor
---

Use `useActionForm` from `nextjs-plus/actions/client` to show Zod errors first
and keep edits after a failed save. Use `form.saved` for the last successful
values and `form.result` for current feedback. The hook preserves newer edits
while a save is in progress.
Client validation and callbacks require JavaScript.
