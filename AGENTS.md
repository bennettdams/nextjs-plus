# Repository instructions

## README structure

Every change to the root `README.md` must preserve the numbered feature overview.

- Start with the library name and a short description of what it helps developers do.
- Put a **TL;DR** immediately after the description. Introduce the shared example in one sentence, then give the 🧩 and 💡 legend once.
- Give each available feature a numbered TL;DR entry. Link the feature name to its section and show its package import path.
- Above each short TL;DR code example, write two separate paragraphs in this order.
  - 🧩 Explain in one sentence what the library does for the developer.
  - 💡 Explain in one sentence what the example builds or what the user will see.
- Give each feature its own numbered section in the README. Match the number, name, and order in the TL;DR. Number subsections within each feature, such as `2.1` and `2.2`.
- Keep setup instructions and the roadmap out of the TL;DR.
- When a feature changes, update its summary and section together. Check that each TL;DR link opens the matching heading.

## README examples

- Follow one story across the TL;DR and detailed sections. In the todo app, find **Buy milk** in a filtered list, rename it to **Buy oat milk**, and refresh the detail page and list.
- Reuse the same names, schemas, IDs, and sample values. When an example changes, check that later examples still work with its output.
- Show where the helper fits in the app. For example, include the exported async Server Action with its parameters, validation, save, and return values.
- Inside code snippets, put each emoji and a short description on its own comment line directly above the code it explains. Use 🧩 for nextjs-plus helpers and 💡 for application code.
- Group related lines under one comment. Describe the specific task, such as `// 💡 Check ownership and save the title`. Avoid repeated phrases like "Bring your own".
