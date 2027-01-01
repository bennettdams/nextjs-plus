export function errorId(id: string, key: string) {
  return `${id}-error-${encodeURIComponent(key)}`;
}

function byPosition(a: Element, b: Element) {
  return a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
}

// Use the ARIA link for both native and custom controls, including external
// inputs. Prefer the selected radio in a group.
export function focusFirstError(document: Document, id: string, keys: string[]) {
  const targets = new Set<HTMLElement>();
  const messages: HTMLElement[] = [];
  for (const key of keys) {
    const target = errorId(id, key);
    const linked = [
      ...document.querySelectorAll<HTMLElement>(`[aria-describedby~="${CSS.escape(target)}"]`),
    ];
    const selected = linked.find((control) => control.matches('input[type="radio"]:checked'));
    for (const control of selected ? [selected] : linked) targets.add(control);
    const message = document.getElementById(target);
    if (message) messages.push(message);
  }
  for (const target of [...targets].sort(byPosition)) {
    if (target.hasAttribute("readonly")) continue;
    target.focus();
    if (target.matches(":focus")) return;
  }
  messages.sort(byPosition)[0]?.scrollIntoView({ block: "center" });
}

// Named controls can shadow properties on the form, including ownerDocument.
export function formDocument(form: HTMLFormElement): Document {
  return Reflect.get(Node.prototype, "ownerDocument", form) ?? document;
}
