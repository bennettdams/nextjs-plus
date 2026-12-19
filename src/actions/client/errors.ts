type Issue = { readonly path: readonly PropertyKey[]; readonly message: string };

export function formErrors(names: object, issues: readonly Issue[], hidden?: ReadonlySet<string>) {
  const fields = new Map<string, string[]>();
  const root: string[] = [];
  for (const { path, message } of issues) {
    const name = path[0];
    if (typeof name !== "string" || !Object.hasOwn(names, name)) {
      root.push(message);
    } else if (!hidden?.has(name)) {
      const messages = fields.get(name) ?? [];
      messages.push(message);
      fields.set(name, messages);
    }
  }
  return { fields, root };
}
