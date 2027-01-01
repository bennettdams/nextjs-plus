import type { Issue } from "./draft.js";
import type { State } from "./state.js";

type Control = HTMLInputElement | HTMLTextAreaElement;
type Values = Record<string, unknown>;

// Return only the text controls that fieldProps of this hook has bound.
function boundControls(form: HTMLFormElement, id: string): Control[] {
  return [...Reflect.get(HTMLFormElement.prototype, "elements", form)].filter((control) =>
    isBound(control, id),
  );
}

export function isBound(target: EventTarget, id: string): target is Control {
  // Portals can put the control in a different window. A radio or checkbox
  // has a fixed value even when it isn't checked.
  const control = target as Control;
  return (
    (control.tagName === "TEXTAREA" ||
      (control.tagName === "INPUT" && control.type !== "radio" && control.type !== "checkbox")) &&
    control.dataset.actionForm === id
  );
}

// Browsers rewrite some values when React sets them. A single-line input drops
// line breaks, and a color input lowercases its value. Let a copy of the
// control do the same, so only changes made after rendering count.
export function displays(control: Control, value: unknown) {
  if (control.value === value) return true;
  if (typeof value !== "string") return false;
  const copy = control.cloneNode() as Control;
  copy.value = value;
  return control.value === copy.value;
}

// Never use DOM values as the payload. A widget that silently writes to the
// DOM could otherwise lose edits.
export function mismatches(
  form: HTMLFormElement,
  id: string,
  rendered: Values,
  current: State<Values>,
  editing?: string,
) {
  let issues = current.stale;
  for (const control of boundControls(form, id)) {
    const { name } = control;
    const value = rendered[name];
    if (name === editing || value !== current.values[name] || displays(control, value)) continue;
    if (!issues.some((issue) => issue.path[0] === name)) {
      issues = [
        ...issues,
        {
          path: [name],
          message: "This value changed outside the form. Re-enter it before saving.",
        },
      ];
    }
  }
  return issues;
}

// A number or date input reports unfinished text such as "-" as an empty value.
export function unfinishedInputs(form: HTMLFormElement, id: string): Issue[] {
  return boundControls(form, id)
    .filter((control) => control.willValidate && control.validity.badInput)
    .map((control) => ({ path: [control.name], message: control.validationMessage }));
}

// React doesn't clear unfinished text, because the value is already empty.
export function clearUnfinished(form: HTMLFormElement, id: string, name?: string) {
  for (const control of boundControls(form, id)) {
    if ((name === undefined || control.name === name) && control.validity.badInput)
      control.value = "";
  }
}

// Before hydration, the browser can restore or autofill text in the server's HTML.
export function prefilledValues(form: HTMLFormElement, id: string, values: Values) {
  return boundControls(form, id)
    .filter((control) => !displays(control, values[control.name]))
    .map((control) => [control.name, control.value] as const);
}
