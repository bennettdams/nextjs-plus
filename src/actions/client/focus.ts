import { isVisibleControl } from "./hidden.js";

function byPosition(a: Element, b: Element) {
  return a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
}

// Focus the first control on the page that the user can fix. A custom widget
// counts if its aria-describedby points to the field's error element.
export function focusFirstError(
  form: HTMLFormElement,
  names: Iterable<string>,
  errorId: (name: string) => string,
) {
  const controls = [...Reflect.get(HTMLFormElement.prototype, "elements", form)].filter(
    isVisibleControl,
  );
  const targets = new Set<HTMLElement>();
  const messages: HTMLElement[] = [];
  for (const name of names) {
    const id = errorId(name);
    const named = controls.filter((control) => control.name === name);
    const selected = named.find(
      (control) =>
        control instanceof HTMLInputElement && control.type === "radio" && control.checked,
    );
    const linked = document.querySelectorAll<HTMLElement>(
      `[aria-describedby~="${CSS.escape(id)}"]`,
    );
    for (const target of selected ? [selected] : [...named, ...linked]) targets.add(target);
    const message = document.getElementById(id);
    if (message) messages.push(message);
  }
  for (const target of [...targets].sort(byPosition)) {
    if (target.hasAttribute("readonly")) continue;
    // Disabled, hidden and unfocusable elements ignore this call.
    target.focus();
    if (target.matches(":focus")) return;
  }
  messages.sort(byPosition)[0]?.scrollIntoView({ block: "center" });
}
