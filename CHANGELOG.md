# nextjs-plus

## 2.0.0

### Major Changes

- 8ceca86: Forms keep their values in React state. `useActionForm` holds the draft and sends it to your Server Action as one object, such as `{ id: "42", title: "Buy oat milk" }`. The todo ID stays in the draft, so the form needs no hidden input.

  Pass the same Zod schema to both helpers. `useActionForm` validates the draft in the browser before it calls the Server Action. `defineFormAction` validates the draft again on the server and then calls your handler with the parsed data.

  ```tsx
  const form = useActionForm(renameSchema, renameTodo, {
  	initialValues: { id, title },
  	onSuccess: (saved, form) => form.reset({ id, title: saved.title }),
  });

  <form {...form.props}>
  	<input {...form.fieldProps("title")} />
  	<button>Save</button>
  </form>;
  ```

  - When validation fails or the action returns a failure, users keep what they typed. A thrown error can replace the form with an error boundary and discard the draft.
  - When users keep typing during a save, their newer edits stay on screen after the save finishes.
  - After a save, the form shows the submitted values. To clear a create form, call `form.reset()` in `onSuccess`. To show what the server saved, pass a complete draft, as in `form.reset({ id, title: saved.title })`.
  - `fieldProps` binds a required string to an input or a textarea. For checkboxes, dates, radio groups, and custom controls, spread `form.aria(key)` on the control and call `form.setValue(key, value)` when the control changes.
  - `fail.at(["todos", 1, "title"], "Title already taken.")` shows an error on one field in a list. With `rowKey`, the error stays with its todo when users reorder or remove rows.
  - `numberText({ locale: "de-DE" })` reads the text `1,5` as the number `1.5`. Call `.encode(1.5)` on the same schema to get `"1,5"` back.

  If users can switch the number format in another tab, keep the original locale in the draft and compare it on the server before you save. The [locale check in Forms, section 5.4.4](https://github.com/bennettdams/nextjs-plus#544-check-the-number-format-when-the-locale-can-change) shows the schema and the action.

  For code that reads `FormData` directly, use the standalone `parseFormData` and `formFields` helpers.

## 1.4.0

### Minor Changes

- 42e7c2f: Forms need less code for access checks, custom controls, and optional text fields. Some imports and one name changed, so read **Update your code** before upgrading.

  **Update your code**

  - Import `ok`, `fail`, `param`, `route`, `defineSearchParams`, `formFields`, `parseFormData`, and their types from `nextjs-plus`. `nextjs-plus/server` and `nextjs-plus/client` no longer export them.

    ```ts
    // Before
    import { defineFormAction, fail, ok } from "nextjs-plus/server";

    // After
    import { fail, ok } from "nextjs-plus";
    import { defineFormAction } from "nextjs-plus/server";
    ```

  - `gated` is now called `guarded`. It works the same way: the guard runs before every query, including cache hits.

    ```ts
    // Before
    import { gated } from "nextjs-plus/server";
    const todo = gated(requireAccess, readTodo);

    // After
    import { guarded } from "nextjs-plus/server";
    const todo = guarded(requireAccess, readTodo);
    ```

  - An empty text input now becomes `null` if the schema allows `null`. Numbers, dates, and booleans already worked this way. As a result, an optional URL field can be left blank.

    ```ts
    const schema = z.object({
      note: z.string().nullable(),
      website: z.url().nullable(),
    });

    // The user leaves both fields empty.
    // Before: note is "", and website fails because "" isn't a URL.
    // After:  note is null, and website is null.
    ```

    If your code checks a nullable text field for `""`, check for `null` instead. Nothing changes for other fields. Text fields that don't allow `null` still get `""`, and fields missing from the form still follow the schema's `optional()` or `default()`.

  **New**

  - Check access before the server reads a form. Pass a `guard` to `defineFormAction`. It runs on every submission, before validation. To stop the submission, throw, redirect, or return a failure. Any other return value reaches your handler as `guard`.

    ```ts
    async function requireWorkspace() {
      return (await getWorkspace()) ?? fail.root("Open a workspace first.");
    }

    export const renameTodo = defineFormAction(
      renameSchema,
      { guard: requireWorkspace },
      async ({ data, guard, fail }) => {
        // guard is the workspace that requireWorkspace returned
        const saved = await saveTitle(guard, data);
        if (!saved) return fail.root("Todo unavailable.");
        return ok({ title: saved.title });
      },
    );
    ```

  - After a failed submit, `useActionForm` moves the focus to the first field the user can fix, so keyboard and screen reader users land on the problem. If no field with an error can take focus, for example because it's a hidden input, the page scrolls to the first error message instead.

  - Validate custom controls, such as a slider that submits its value through a hidden input. The browser fires no event when React updates that input, so call `form.validateField(name)` in the same handler that updates your state.

  - Pass `onReset` to `useActionForm` to reset controls that keep their value in React state. It runs when the user resets the form, and after a successful save. If the user changed the form while it was saving, the hook skips the reset and keeps the newer value.

    ```tsx
    const [rating, setRating] = useState<number | null>(null);
    const form = useActionForm(ratingSchema, saveRating, {
      // Clear the slider when the form resets
      onReset: () => setRating(null),
    });

    function change(value: number) {
      setRating(value);
      // Show or clear the error for the new value
      form.validateField("rating");
    }
    ```

  - `form.hiddenProps` accepts `null` for a nullable field, for example `form.hiddenProps("note", null)`.

  - Use `ok`, `fail`, `ActionResult`, and `ActionFailure` in client code. A client function can now return the same results as a Server Action, for example to use it with `withCallbacks`.

    ```ts
    import { ok, type ActionResult } from "nextjs-plus";

    function skip(): Promise<ActionResult<string>> {
      return Promise.resolve(ok("Skipped"));
    }
    ```

### Patch Changes

- 42e7c2f: Numbers no longer change their value when the user switches locales in another tab.

  For example, a form opens in `en-US`, where `1.234` means one point two three four. The user then switches to `de-DE` in another tab. Before this fix, the server read the same text as `1234`.

  If you pass `locale` to `useActionForm`, the form now sends that locale with each submission. If it doesn't match the server's locale and the form contains a localized number, `defineFormAction` stops before your handler runs and returns the error "Your number format changed. Check your numbers before saving again." in `form.rootErrors`. The user keeps the entered values and can check them before saving again. Fields in `nativeNumbers` aren't affected, because the browser submits them in the same format in every locale.

- 42e7c2f: `useSearchParamsState().values` now returns the same object on every render as long as the definition and the URL query don't change. You can use it in `useEffect` and `useMemo` dependencies without running them on every render.

  `useActionForm` now resets the form after a successful save even if a custom widget dispatches its own `input` event and stops it from bubbling. Before, such a widget could make the hook treat the form as edited and skip the reset.

  TypeScript now reports an error when a schema passed to `defineFormAction`, `useActionForm`, or `parseFormData` contains a field the form can't submit, such as a nested object or a union. Before, you only found out at runtime. To validate such a value with `parseFormData`, pass it through `extra`, and Zod checks it directly.

## 1.3.0

### Minor Changes

- c897c01: Build a form from one shared schema. The new `defineFormAction` validates each submission on the server and only runs your code if the data is valid. Pass the action to `useActionForm` to connect it to your form.
  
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

## 1.2.0

### Minor Changes

- Pass `params` to `route()` to validate outgoing links and read typed values with `parseParams()` in pages and Route Handlers. Each field checks one segment, including each item in a catch-all path. Path numbers reject integers outside the safe range. Routes without `params` keep their existing behavior.

  ```ts
  const params = { todoId: param.string(z.string().regex(/^\d+$/)) };
  const todo = route("/todos/[todoId]", { params, search: filters });
  ```

- 82def50: `param` replaces `sp` and defines both search and path parameters. The `sp` export is removed. Rename it in your imports and field definitions, for example from `sp.string()` to `param.string()`. The field helpers work the same way. The new `ParamField` type names a field, so packages that emit declarations can export shared fields. Schemas can now rewrite text in any way that a second run leaves unchanged, such as `z.string().normalize()`. Before, reading such a value threw a `TypeError`.
  
## 1.1.0

### Minor Changes

- Three entry points replace the seven feature imports. The helper names and call signatures stay the same.
  
  | Previous import                                                            | New import           |
  | -------------------------------------------------------------------------- | -------------------- |
  | `nextjs-plus/search-params`, `nextjs-plus/routes`, `nextjs-plus/form-data` | `nextjs-plus`        |
  | `nextjs-plus/actions`, `nextjs-plus/cache`                                 | `nextjs-plus/server` |
  | `nextjs-plus/actions/client`, `nextjs-plus/search-params/client`           | `nextjs-plus/client` |
  
  Both environment-specific imports also include the shared helpers. In a Server Action, for example, import `fail`, `ok`, and `parseFormData` together from `nextjs-plus/server`.
  
  `route` now rejects every path until Next.js has generated your route types. Before, missing types turned the path check off without an error. Include `.next/types/**/*.ts` in your TypeScript project and run `next typegen` before a standalone type check.

## 1.0.0

### Major Changes

- Initial release of nextjs-plus with the following features:
  
  🧩 marks nextjs-plus code. 💡 marks code you write yourself.
  
  1. Search params · `nextjs-plus/search-params`
  
     🧩 Declare each query parameter once with Zod, so Server and Client Components read the URL into the same typed values with defaults for missing or invalid input.
  
     💡 **Example:** Read `?page=2&labels=home&labels=work` as the number `2` and a list of two labels.
  
     ```ts
     // 💡 Bring your own schemas
     const page = z.coerce.number().int().positive();
     const label = z.enum(["home", "work"]);
  
     // 🧩 Describe the query once, then read it
     const filters = defineSearchParams({ page: sp.number(page).default(1), labels: sp.list(label) });
     const values = filters.parse({ page: "2", labels: ["home", "work"] });
     // Result: { page: 2, labels: ["home", "work"] }
     ```
  
  2. Typed routes · `nextjs-plus/routes`
  
     🧩 Build links from the route types Next.js generates, so TypeScript flags a mistyped path or a missing parameter before it becomes a broken link.
  
     💡 **Example:** Link to todo 42 and keep the filters from example 1.
  
     ```ts
     // 🧩 TypeScript rejects paths that don't exist in your app
     const todo = route("/todos/[todoId]", { search: filters });
     const href = todo.href({ todoId: 42 }, values);
     // Result: "/todos/42?page=2&labels=home&labels=work"
     ```
  
  3. Client URL state · `nextjs-plus/search-params/client`
  
     🧩 Update URL filters from Client Components with typed values, so your controls show the change immediately while the server renders the new results.
  
     💡 **Example:** Select the `home` label, reset the page to 1, and add a browser history entry.
  
     ```ts
     // 🧩 In a Client Component
     const { set } = useSearchParamsState(filters);
  
     // 💡 Bring your own event handler. `null` resets `page` to its default.
     function showHome() {
       set({ labels: ["home"], page: null }, { history: "push" });
     }
     // Result: The URL becomes "?labels=home". Back restores the old filters.
     ```
  
  4. Form data · `nextjs-plus/form-data`
  
     🧩 Check `FormData` against a Zod schema without losing repeated values, such as a group of checkboxes.
  
     💡 **Example:** Keep every checked label and pass the valid filters to `set` from example 3.
  
     ```ts
     // 💡 Bring your own schema, reusing `page` and `label` from example 1
     const schema = z.object({ page: page.nullable(), labels: z.array(label).default([]) });
  
     // 🧩 Read every value for each field
     const result = parseFormData(schema, formData);
     // Result for "page=&labels=home&labels=work": { page: null, labels: ["home", "work"] }
  
     // 💡 Bring your own logic: pass valid filters to `set` from example 3
     if (result.success) set(result.data);
     ```
  
  5. Action results · `nextjs-plus/actions`
  
     🧩 Return success or errors from a Server Action in one typed shape, so the UI can show each error next to its field.
  
     💡 **Example:** Validate the submission and return either the intent or Zod's field errors.
  
     ```ts
     // 💡 Bring your own Server Action and schema (`changeSchema`)
  
     // 🧩 Validate the form and return Zod's messages with their field names
     const result = parseFormData(changeSchema, formData);
     if (!result.success) return fail.fromSchema(result.error);
  
     // 💡 Bring your own logic: check ownership and save the change
  
     // 🧩 Return typed data to the client
     return ok({ intent: result.data.intent });
     // Result: { status: "success", data: { intent } }
     // or { status: "error", issues: [{ path, message }] }
     ```
  
  6. Action callbacks · `nextjs-plus/actions/client`
  
     🧩 Run client code, such as showing a notice, exactly once for each Server Action result.
  
     💡 **Example:** Show "Completed" or "Deleted" after a successful change and clear the notice on error.
  
     ```ts
     // 💡 Bring your own Server Action (`changeTodo`) and notice (`notify`)
  
     // 🧩 Wrap the action from example 5
     const save = withCallbacks(changeTodo, {
       onSuccess: ({ intent }) => notify(intent === "complete" ? "Completed" : "Deleted"),
       onError: () => notify(""),
     });
     const [result, action, pending] = useActionState(save, null);
     ```
  
  7. Action forms · `nextjs-plus/actions/client`
  
     🧩 Connect a form to a Zod schema and a Server Action, with browser-side validation and accessible error messages built in.
  
     💡 **Example:** Create a todo with a title field and its error message.
  
     ```tsx
     // 💡 Bring your own schema (`todoSchema`) and Server Action (`createTodo`)
  
     // 🧩 Connect them
     const form = useActionForm(todoSchema, createTodo);
  
     // 💡 Bring your own markup. Spread the helpers onto native elements.
     <form {...form.props}>
       <input {...form.fieldProps("title")} aria-label="Title" />
       <p id={form.errorId("title")}>{form.fieldErrors("title").join(" ")}</p>
       <button disabled={form.isPending}>Create todo</button>
     </form>;
     ```
  
  8. Cache helpers · `nextjs-plus/cache`
  
     🧩 Name cache tags with typed functions, so the code that caches data and the code that refreshes it always use the same tag.
  
     💡 **Example:** Tag a cached todo and refresh it after a Server Action changes it.
  
     ```ts
     // 🧩 Declare each tag once
     const tags = defineCacheTags({
       todo: tag((workspaceId: string, id: string) => [workspaceId, id]),
     });
  
     // 🧩 In a cached read. The tag is "todo:w1:42".
     cacheTags(tags.todo("w1", "42"));
  
     // 💡 Bring your own Server Action. After the write succeeds, refresh the tag.
     updateTags(tags.todo("w1", "42"));
     ```
