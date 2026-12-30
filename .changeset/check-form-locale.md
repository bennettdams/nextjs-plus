---
"nextjs-plus": patch
---

Prevent a locale change in another tab from turning `1.234` into `1234` on submit. When `useActionForm` and `defineFormAction` disagree on the locale for a submitted number, the form keeps the draft and reports the problem in `form.rootErrors`. Native number inputs are unaffected.
