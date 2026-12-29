# nextjs-plus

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
