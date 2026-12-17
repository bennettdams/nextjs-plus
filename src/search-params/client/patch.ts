import type { Source } from "../parse.js";

export type Search = {
  keys: object;
  serialize(values: Record<string, unknown>): URLSearchParams;
  parse(input: Source): Record<string, unknown>;
};

export const resetQuery = Symbol("reset");
export type Patch = ReturnType<typeof preparePatch>;

// Validate once and snapshot mutable inputs. Keep clears as empty entries so
// we can apply the same edit to a different URL after a redirect.
export function preparePatch(
  definition: Search,
  patch: Record<string, unknown> | typeof resetQuery,
  dropUnknown: boolean,
) {
  if (patch !== resetQuery && (!patch || typeof patch !== "object" || Array.isArray(patch))) {
    throw new TypeError("Expected a search parameter patch object");
  }
  const serialized = patch === resetQuery ? new URLSearchParams() : definition.serialize(patch);
  const fields = new Map<string, { values: string[]; instant: number | undefined }>();
  for (const key of Object.keys(definition.keys)) {
    if (patch !== resetQuery && !Object.hasOwn(patch, key)) continue;
    const value = patch === resetQuery ? undefined : patch[key];
    fields.set(key, {
      values: serialized.getAll(key),
      instant: value instanceof Date ? value.getTime() : undefined,
    });
  }
  return { fields, dropUnknown };
}

export function applyPatch(definition: Search, current: URLSearchParams, patch: Patch) {
  const next = new URLSearchParams();
  let changed = false;
  let parsed: Record<string, unknown> | undefined;
  for (const key of Object.keys(definition.keys)) {
    const before = current.getAll(key);
    const field = patch.fields.get(key);
    const after = field?.values ?? before;
    if (before.length !== after.length || before.some((value, i) => value !== after[i])) {
      // ISO timestamps with different offsets can name the same instant.
      if (field?.instant !== undefined && before.length === 1 && after.length === 1) {
        parsed ??= definition.parse(current);
        const previous = parsed[key];
        if (previous instanceof Date && previous.getTime() === field.instant) {
          next.append(key, before[0]!);
          continue;
        }
      }
      changed = true;
    }
    for (const value of after) next.append(key, value);
  }
  for (const [key, value] of current) {
    if (Object.hasOwn(definition.keys, key)) continue;
    if (patch.dropUnknown) changed = true;
    else next.append(key, value);
  }
  return changed ? next : current;
}
