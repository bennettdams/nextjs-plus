---
"nextjs-plus": major
---

Forms now keep their values in React state. This changes what your Server Action receives. For example, when someone renames a todo, `useActionForm` sends a single object like `{ id: "42", title: "Buy oat milk" }`. The form no longer reads values from `FormData`, so the todo ID can stay in React state without a hidden input.

This release removes the two-argument `action(previousState, formData)` signature and the form helpers `hiddenProps`, `validateField`, and `fields`. The form options no longer include `locale`, `nativeNumbers`, or `permalink`. Each form requires `initialValues`, and `fieldProps` binds required strings. The form needs JavaScript.

Use the same Zod schema in the browser and on the server. `useActionForm` checks the values before submitting, and `defineFormAction` checks them again before calling your save function.

- After hydration, users keep what they typed if validation fails or the action returns a failure. A thrown error can replace the form with an error boundary. If they keep typing while a save is in progress, their newer edits stay on screen when it finishes.
- After a save, the form keeps the submitted values. It no longer resets automatically. Call `form.reset()` in `onSuccess` to clear a create form, or pass values to show what the server saved, as in `onSuccess: (saved, form) => form.reset({ id, title: saved.title })`.
- In an editable list, use `fail.at` to show an error on a specific field, such as the second todo's title. With `rowKey`, the error follows that todo when users reorder the list.
- With `numberText({ locale: "de-DE" })`, users can type `1,5` and your save function receives the number `1.5`. Call `.encode(1.5)` on the same schema to display `1,5` again.

If you work directly with `FormData`, `parseFormData` and `formFields` remain available as standalone helpers.

### Update your code

If your app calls a form action directly, pass the draft as its only argument. Keep the same schema and access checks on the server.

```diff
- await renameTodo(null, new FormData(element));
+ await renameTodo({ id: "42", title: "Buy oat milk" });
```

Move IDs and default values into `initialValues`. Use the callback's `reset` to show the trimmed title after saving. Remove the hidden input and the input's `defaultValue`.

```diff
- const form = useActionForm(renameSchema, renameTodo);
+ const form = useActionForm(renameSchema, renameTodo, {
+   initialValues: { id, title },
+   onSuccess: (saved, form) => form.reset({ id, title: saved.title }),
+ });

  <form {...form.props}>
-   <input {...form.hiddenProps("id", id)} />
-   <input {...form.fieldProps("title")} defaultValue={form.saved?.title ?? title} />
+   <input {...form.fieldProps("title")} />
    <button>Save</button>
  </form>
```

For a number typed as text, import `numberText` from `nextjs-plus` and start with `hours: ""`. Keep `fieldProps("hours")` on the text input. Use `numberText()` for an input with `type="number"`, which gives you a decimal point even when the browser displays a comma.

```diff
- const schema = z.object({ hours: z.number().positive() });
+ const schema = z.object({ hours: numberText({ locale: "de-DE" }).pipe(z.number().positive()) });
```

**Check for locale changes before saving.** The hook no longer sends the locale automatically. If a user switches from English to German in another tab, the server could read `1.234` as `1234`. Keep the original locale in the draft, parse with that locale, and compare it with the current server setting before writing. See [Forms, section 5.4.4](https://github.com/bennettdams/nextjs-plus#544-check-the-number-format-when-the-locale-can-change).

For booleans and dates, store the value your schema expects. Start with `done: false` and `due: null` for `z.boolean()` and `z.date().nullable()`. The date input below uses UTC midnight.

```diff
- <input type="checkbox" {...form.fieldProps("done")} />
- <input type="date" {...form.fieldProps("due")} />
+ <input type="checkbox" {...form.aria("done")} checked={form.values.done}
+   onChange={(event) => form.setValue("done", event.currentTarget.checked)} />
+ <input type="date" {...form.aria("due")} value={form.values.due?.toISOString().slice(0, 10) ?? ""}
+   onChange={(event) => form.setValue("due", event.currentTarget.valueAsDate)} />
```

For a radio group with a string enum, bind each choice to the draft. Spread `aria` on the focusable control so blur validation and error focus work.

```diff
- <input type="radio" {...form.fieldProps("list")} value={list} />
+ <input type="radio" name="list" value={list} {...form.aria("list")}
+   checked={form.values.list === list} onChange={() => form.setValue("list", list)} />
```

If a blank note means deletion, keep `fieldProps("note")` and start with `note: savedNote ?? ""`. Let the shared schema convert empty text to `null` for the save function.

```diff
- const schema = z.object({ note: z.string().nullable() });
+ const schema = z.object({ note: z.string().transform((text) => text || null) });
```

For drafts that need to distinguish missing, empty, and deleted notes, use `aria` and `setValue` to choose the value explicitly.

For custom controls, replace separate state, hidden inputs, and `validateField` with `setValue`.

```diff
- const { name, ...aria } = form.fieldProps("rating");
- <Rating {...aria} value={rating} onChange={(value) => {
-   setRating(value);
-   form.validateField(name);
- }} />
- {rating !== null && <input {...form.hiddenProps("rating", rating)} />}
+ <Rating {...form.aria("rating")} value={form.values.rating}
+   onChange={(value) => form.setValue("rating", value)} />
```
