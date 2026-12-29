---
"nextjs-plus": minor
---

Build a form from one shared schema. The new `defineFormAction` validates each submission on the server and only runs your code if the data is valid. Pass the action to `useActionForm` to connect it to your form.

```ts
// actions.ts
export const renameTodo = defineFormAction(renameSchema, async ({ data, fail }) => {
  const saved = await saveTitle(data);
  if (!saved) return fail.root("Todo unavailable.");
  return ok({ title: saved.title });
});
```

```tsx
// rename-form.tsx
const form = useActionForm(renameSchema, renameTodo);

<form {...form.props}>
  <input {...form.hiddenProps("id", id)} />
  <input {...form.fieldProps("title")} defaultValue={title} />
</form>;
```

**New**

- TypeScript reports an error if the schemas of the form and the action don't match, or if you misspell a field name in the handler's `fail.fields`.
- TypeScript also reports an error if the form and the action set different `nativeNumbers`. Otherwise, the browser could accept `1.234` and the server could save `1234`.
- The handler can be `async` or return the result of `ok` or `fail` directly.
- `form.hiddenProps("id", id)` adds a hidden input, for example to submit the ID of the record being edited. TypeScript checks the name and the value.
- The `locale` option of `defineFormAction` can be a function, so you can read numbers in each user's own format.
- You can import the types `ActionResult`, `ActionFailure`, and `CacheTag` from `nextjs-plus/server`. Import `ActionForm` from `nextjs-plus/client` to pass a form to another component.

**Changed**

- `form.rootErrors` now includes errors for fields the user can't see, such as a missing or invalid hidden ID. If you already show the error in an element with the field's `errorId`, it isn't repeated in `rootErrors`.
- `parseFormData` now reports all field errors at once. Before, a value it couldn't read, such as `abc` for a number, hid validation errors on other fields, such as a blank title. As a result, transforms and refinements on the other fields now run in this case too.
- Numbers, dates, and booleans that can't be read now show the error message from your schema, if you set one.
- Rules that compare several fields wait until every value can be read, so one bad value no longer causes a misleading error on another field. Rules for a whole array wait for its items in the same way.
- Errors are listed in the order of the fields in your schema.
