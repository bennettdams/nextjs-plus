import type { ActionFailure } from "../index.js";
import type { RowKeys } from "../paths.js";

export type Issue = ActionFailure["issues"][number];
export type Path = Issue["path"];
type Rows = Map<string, { tokens: symbol[]; byId: Map<string | number, symbol> }>;
export type Snapshot<D> = { values: D; rows: Rows };

export function pathKey(path: string | Path) {
  return JSON.stringify(typeof path === "string" ? [path] : path);
}

function read(value: unknown, path: Path) {
  for (const part of path) {
    if (!value || typeof value !== "object" || !Object.hasOwn(value, part)) return;
    value = (value as Record<string | number, unknown>)[part];
  }
  return value;
}

// A token lives only while its row is present. Removing and reinserting the
// same ID during a request must not revive the submitted row's errors.
export function snapshot<D>(values: D, keys?: RowKeys<D>, previous?: Snapshot<D>): Snapshot<D> {
  const rows: Rows = new Map();
  for (const [field, key] of Object.entries(keys ?? {}) as [
    string,
    (row: unknown) => string | number,
  ][]) {
    const list: unknown = read(values, [field]);
    if (list == null) continue;
    if (!Array.isArray(list)) throw new TypeError(`Expected an array at "${field}"`);
    const old = previous?.rows.get(field);
    if (old && list === read(previous?.values, [field])) {
      rows.set(field, old);
      continue;
    }
    const byId = new Map<string | number, symbol>();
    const tokens = list.map((item: unknown) => {
      const id = key(item);
      if (typeof id !== "string" && !Number.isFinite(id))
        throw new TypeError(`Invalid row key in "${field}"`);
      if (byId.has(id)) throw new TypeError(`Duplicate row key "${id}" in "${field}"`);
      const token = old?.byId.get(id) ?? Symbol();
      byId.set(id, token);
      return token;
    });
    rows.set(field, { tokens, byId });
  }
  return { values, rows };
}

export function movePath(path: Path, before: Rows, after: Rows): Path | undefined {
  const [field, index, ...rest] = path;
  if (typeof field !== "string" || typeof index !== "number") return path;
  const source = before.get(field);
  if (!source) return path;
  const token = source.tokens[index];
  if (!token) return;
  const position = after.get(field)?.tokens.indexOf(token);
  if (position === undefined || position < 0) return;
  return [field, position, ...rest];
}

export function currentIssues<D>(
  issues: readonly Issue[],
  before: Snapshot<D>,
  after: Snapshot<D>,
  keepChanged = false,
): Issue[] {
  return issues.flatMap(({ path, message }) => {
    if (!path.length) return [{ path, message }];
    const current = movePath(path, before.rows, after.rows);
    if (!current) return [];
    if (!keepChanged && !Object.is(read(before.values, path), read(after.values, current)))
      return [];
    return [{ path: current, message }];
  });
}

// A single control can own an object or list. Prefer the most specific
// mounted error element, falling back to the form summary.
export function errorFallbacks(issues: readonly Issue[], mounted: (key: string) => boolean) {
  const fallbacks = new Map<string, string>();
  for (const { path } of issues) {
    const key = pathKey(path);
    if (!path.length || fallbacks.has(key) || mounted(key)) continue;
    let parent = path.slice(0, -1);
    while (parent.length && !mounted(pathKey(parent))) parent = parent.slice(0, -1);
    fallbacks.set(key, pathKey(parent));
  }
  return fallbacks;
}

export function messagesFor(issues: readonly Issue[], fallbacks?: ReadonlyMap<string, string>) {
  const messages = new Map<string, string[]>();
  function add(key: string, message: string) {
    const group = messages.get(key) ?? [];
    if (!group.includes(message)) group.push(message);
    messages.set(key, group);
  }
  for (const { path, message } of issues) {
    const key = pathKey(path);
    // Keep exact lookups available even if a component mounts its message
    // only after fieldError returns a value.
    add(key, message);
    const fallback = fallbacks?.get(key);
    if (fallback) add(fallback, message);
  }
  return messages;
}
