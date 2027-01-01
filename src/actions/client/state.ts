import { fail } from "../index.js";
import type { DraftKey, DraftSchema, RowKeys } from "../paths.js";
import {
  currentIssues,
  movePath,
  pathKey,
  snapshot,
  type Issue,
  type Path,
  type Snapshot,
} from "./draft.js";

export type State<D> = Snapshot<D> & {
  touched: Path[] | "all";
  local: readonly Issue[];
  server: readonly Issue[];
  stale: readonly Issue[];
  unfinished: readonly Issue[];
};

export function initialState<D>(values: D, keys?: RowKeys<D>): State<D> {
  return {
    ...snapshot(values, keys),
    touched: [],
    local: [],
    server: [],
    stale: [],
    unfinished: [],
  };
}

function validate(
  schema: DraftSchema,
  values: unknown,
  touched: Path[] | "all",
  unfinished: readonly Issue[],
): readonly Issue[] {
  if (touched !== "all" && !touched.length) return [];
  const parsed = schema.safeParse(values);
  const issues: Issue[] = parsed.success ? [] : [...fail.fromSchema(parsed.error).issues];
  // An optional field could accept unfinished text as a deliberate clear. Use
  // the browser's message only if the schema has no explanation for the field.
  for (const issue of unfinished) {
    const name = issue.path[0]!;
    const empty = (values as Record<string, unknown>)[name] === "";
    if (empty && !issues.some(({ path }) => path[0] === name)) issues.push(issue);
  }
  if (touched === "all") return issues;
  const visible = new Set(touched.map(pathKey));
  return issues.filter(
    ({ path }) =>
      !path.length || path.some((_, index) => visible.has(pathKey(path.slice(0, index + 1)))),
  );
}

// Update what the controls show, independent of the draft's values.
export function observe<D>(
  state: State<D>,
  schema: DraftSchema,
  stale: readonly Issue[],
  unfinished: readonly Issue[],
): State<D> {
  if (pathKeys(unfinished) === pathKeys(state.unfinished))
    return stale === state.stale ? state : { ...state, stale };
  const local = validate(schema, state.values, state.touched, unfinished);
  return { ...state, stale, unfinished, local };
}

function pathKeys(issues: readonly Issue[]) {
  return issues.map(({ path }) => pathKey(path)).join();
}

export function edit<D, K extends DraftKey<D>>(
  previous: State<D>,
  schema: DraftSchema,
  name: K,
  update: D[K] | ((previous: D[K]) => D[K]),
  keys?: RowKeys<D>,
  source: "edit" | "callback" = "edit",
): State<D> {
  const value =
    typeof update === "function" ? (update as (old: D[K]) => D[K])(previous.values[name]) : update;
  const next = snapshot<D>({ ...previous.values, [name]: value }, keys, previous);
  const touched =
    previous.touched === "all"
      ? "all"
      : previous.touched.flatMap((path) => {
          const moved = movePath(path, previous.rows, next.rows);
          return moved ? [moved] : [];
        });
  return {
    ...next,
    touched,
    local: validate(schema, next.values, touched, previous.unfinished),
    server: currentIssues(previous.server, previous, next, source === "callback"),
    stale: previous.stale.filter((issue) => issue.path[0] !== name),
    unfinished: previous.unfinished,
  };
}

export function touch<D>(state: State<D>, schema: DraftSchema, path: Path): State<D> {
  if (state.touched === "all" || state.touched.some((item) => pathKey(item) === pathKey(path)))
    return state;
  const touched = [...state.touched, path];
  return { ...state, touched, local: validate(schema, state.values, touched, state.unfinished) };
}

export function prepareSubmission<D>(
  state: State<D>,
  schema: DraftSchema,
  overrides?: Partial<D>,
  keys?: RowKeys<D>,
) {
  const payload = overrides ? { ...state.values, ...overrides } : state.values;
  const submitted = overrides && keys ? snapshot<D>(payload, keys, state) : state;

  // A button can submit a subset of a list. Map its errors back to the
  // editable rows before comparing them with any later edits.
  function draftIssues(issues: readonly Issue[]) {
    if (submitted === state) return issues;
    return issues.map(({ path, message }) => ({
      path: movePath(path, submitted.rows, state.rows) ?? [],
      message,
    }));
  }

  const local = draftIssues(validate(schema, payload, "all", state.unfinished));
  const next: State<D> = { ...state, touched: "all", local, server: [] };
  return {
    state: next,
    payload,
    blocked: !!(local.length || state.stale.length),
    reject(current: State<D>, issues: readonly Issue[]): State<D> {
      return { ...current, server: currentIssues(draftIssues(issues), state, current) };
    },
  };
}

export type Submission = { pending: boolean; edited: boolean; reset: boolean };

export function afterSuccess<D>(state: State<D>, submission: Submission): State<D> {
  if (submission.edited || submission.reset) return state;
  return { ...state, touched: [], local: [] };
}

// A callback can outlive its request. A newer attempt owns the defaults,
// and a newer edit or manual reset owns what the user sees.
export function resetAfterSuccess<D>(
  submission: Submission,
  latest: Submission | null,
  state: State<D>,
) {
  if (submission !== latest) return "ignore";
  if (submission.edited || submission.reset || state.stale.length || state.unfinished.length)
    return "defaults";
  return "reset";
}
