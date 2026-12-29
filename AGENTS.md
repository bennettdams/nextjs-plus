# Repository instructions

## README structure

Every change to the root `README.md` must preserve the numbered feature overview.

- Start with the library name and a short description of what it helps developers do.
- Put a **TL;DR** immediately after the description. Introduce the shared example in one sentence, then give the 🧩 and 💡 legend once.
- Give each available feature a numbered TL;DR entry. Link the feature name to its section and show each package import path it uses.
- Group the form and action helpers under **4. Server Actions** and **5. Forms**.
- Present `defineFormAction` and `useActionForm` as the way to build forms. Form data isn't a feature of its own. Keep `parseFormData` and `formFields` out of the TL;DR and document them in **5.6 Form data**, the last subsection of Forms.
- Above each TL;DR example, write two separate paragraphs in this order. Use one pair for an example that spans a server and a client code block.
  - 🧩 Explain in one sentence what the library does for the developer.
  - 💡 Explain in one sentence what the example builds or what the user will see.
- Give each feature its own numbered section in the README. Match the number, name, and order in the TL;DR. Number subsections within each feature, such as `2.1` and `2.2`. Split a long subsection the same way, such as `5.6.1`.
- Keep setup instructions and the roadmap out of the TL;DR.
- When a feature changes, update its summary and section together. Check that each TL;DR link opens the matching heading.

## README examples

- Follow the same main story in the TL;DR and detailed sections. Find **Buy milk** in a filtered list, rename it to **Buy oat milk**, and refresh the detail page and list.
- In **4. Server Actions**, show a separate **Complete** button for **Buy milk**. Pair `ok` and `fail` on the server with `withCallbacks` on the client. Keep this interaction independent of the rename form.
- In **5. Forms**, define the shared schema first, then show `defineFormAction` and `useActionForm` together. Pass callbacks directly to the hook.
- Assume JavaScript is enabled. Explain that `useActionForm` keeps entered values on failure after hydration. Don't add or document features for submissions before JavaScript loads.
- Reuse the same names, schemas, IDs, and sample values. When an example changes, check that later examples still work with its output.
- Show where the helper fits in the app. For example, include the exported async Server Action with its parameters, validation, save, and return values.
- Inside code snippets, put each emoji and a short description on its own comment line directly above the code it explains. Use 🧩 for nextjs-plus helpers and 💡 for application code.
- Group related lines under one comment. Describe the specific task, such as `// 💡 Check ownership and save the title`. Avoid repeated phrases like "Bring your own".
