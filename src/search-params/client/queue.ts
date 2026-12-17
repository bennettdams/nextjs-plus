import { startTransition } from "react";
import { applyPatch, type Patch, type Search } from "./patch.js";

export type Options = {
  history?: "push" | "replace";
  navigation?: "server" | "shallow";
  unknownKeys?: "keep" | "drop";
  selectHistoryState?: (state: unknown) => Record<string, unknown> | null;
};

type Router = ReturnType<typeof import("next/navigation").useRouter>;
type Edit = { patch: Patch; options: Options; owner: string };
type Draft = { edits: Edit[]; timer: number };
type Subscriber = { notify: () => void; commit: (id: number) => void };

// There is one address bar. All definitions share the current navigation,
// but each definition keeps its own timer and pending fields.
const subscribers = new Set<Subscriber>();
const drafts = new Map<Search, Draft>();
const snapshots = new Map<Search, URLSearchParams>();
let deferred: { definition: Search; patch: Patch; options: Options }[] = [];
let origin: string;
let sequence = 0;
let sent: { id: number; url: URL; definitions: Set<Search> } | undefined;

export function snapshot(definition: Search) {
  return snapshots.get(definition);
}

function preview(definition: Search, current: URLSearchParams) {
  const draft = drafts.get(definition);
  if (!draft) return current;
  return draft.edits.reduce((query, edit) => applyPatch(definition, query, edit.patch), current);
}

function publish() {
  snapshots.clear();
  const base = sent?.url.searchParams ?? new URLSearchParams(location.search);
  for (const definition of sent?.definitions ?? []) snapshots.set(definition, base);
  for (const edit of deferred) snapshots.set(edit.definition, base);
  for (const definition of drafts.keys()) snapshots.set(definition, preview(definition, base));
  for (const subscriber of subscribers) subscriber.notify();
}

function discard(definition: Search) {
  window.clearTimeout(drafts.get(definition)?.timer);
  drafts.delete(definition);
}

export function cancelPending() {
  origin = location.href;
  sent = undefined;
  deferred.length = 0;
  for (const definition of drafts.keys()) discard(definition);
  publish();
}

function shallow(definition: Search, patch: Patch, options: Options) {
  const url = new URL(location.href);
  const query = applyPatch(definition, url.searchParams, patch);
  if (query === url.searchParams) return;
  url.search = query.toString();
  if (options.history === "push") {
    window.history.pushState(null, "", url);
  } else {
    const selected = options.selectHistoryState?.(window.history.state);
    window.history.replaceState(selected ? { ...selected } : null, "", url);
  }
  origin = location.href;
}

// React commits the marker with the router transition even when a redirect
// returns to the original URL. A later navigation supersedes older markers.
export function sync(committed?: number) {
  if (
    sent &&
    (sent.id === committed || (sent.url.href === location.href && origin !== location.href))
  ) {
    if (location.pathname !== sent.url.pathname) return cancelPending();
    origin = location.href;
    sent = undefined;
    for (const edit of deferred.splice(0)) shallow(edit.definition, edit.patch, edit.options);
    publish();
  } else if (origin !== location.href) {
    cancelPending();
  }
}

// A local Next Link prevents the native action in React's delegated handler.
// Check local links after native anchor handlers and before React handles
// the click. Links with an app-level guard opt out and call cancelPending.
function followLink(event: MouseEvent) {
  if (event.defaultPrevented || (!sent && !drafts.size)) return;
  if (event.button || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
  const anchor = event.target instanceof Element && event.target.closest("a[href]");
  if (
    !(anchor instanceof HTMLAnchorElement) ||
    anchor.hasAttribute("download") ||
    anchor.dataset.searchParams === "manual" ||
    (anchor.target && anchor.target !== "_self")
  )
    return;
  const localRoute =
    anchor.origin === location.origin &&
    (anchor.pathname !== location.pathname || anchor.search !== location.search);
  if (event.currentTarget === document.body && !localRoute) return;
  cancelPending();
}

export function subscribe(subscriber: Subscriber) {
  if (!subscribers.size) {
    origin = location.href;
    window.addEventListener("popstate", cancelPending);
    window.addEventListener("hashchange", cancelPending);
    document.body.addEventListener("click", followLink);
    window.addEventListener("click", followLink);
  }
  subscribers.add(subscriber);
  return () => {
    subscribers.delete(subscriber);
    if (!subscribers.size) {
      window.removeEventListener("popstate", cancelPending);
      window.removeEventListener("hashchange", cancelPending);
      document.body.removeEventListener("click", followLink);
      window.removeEventListener("click", followLink);
      cancelPending();
    }
  };
}

export function cancelDraft(definition: Search, owner: string) {
  const draft = drafts.get(definition);
  if (!draft || !draft.edits.some((edit) => edit.owner === owner)) return;
  draft.edits = draft.edits.filter((edit) => edit.owner !== owner);
  if (!draft.edits.length) discard(definition);
  publish();
}

// A newer write owns each key it supplies, even if its control later unmounts.
function keepUnchangedFields(older: Patch, newer: Patch) {
  for (const key of newer.fields.keys()) older.fields.delete(key);
  if (newer.dropUnknown) older.dropUnknown = false;
  return older.fields.size > 0 || older.dropUnknown;
}

export function update(
  definition: Search,
  edit: Edit,
  router: Router,
  delay: number,
  reset: boolean,
) {
  sync();
  const { patch, options } = edit;
  const base = sent?.url.searchParams ?? new URLSearchParams(location.search);
  const current = preview(definition, base);
  const query = applyPatch(definition, current, patch);
  const draft = drafts.get(definition);
  // A new edit can undo a deferred display change before it reaches history.
  const count = deferred.length;
  deferred = deferred.filter(
    (item) => item.definition !== definition || keepUnchangedFields(item.patch, patch),
  );
  // An immediate server write submits the draft even when the form already
  // shows its values. Compare with the URL in send() before navigating.
  const immediate = options.navigation !== "shallow" && delay <= 0;
  if (query === current && !(draft && (immediate || reset))) {
    if (deferred.length !== count) publish();
    return;
  }

  if (options.navigation === "shallow") {
    if (sent) deferred.push({ definition, patch, options });
    else shallow(definition, patch, options);
    if (draft) {
      draft.edits = draft.edits.filter((item) => keepUnchangedFields(item.patch, patch));
      if (!draft.edits.length) discard(definition);
    }
    publish();
  } else if (delay > 0) {
    const edits = draft?.edits.filter((item) => keepUnchangedFields(item.patch, patch)) ?? [];
    edits.push(edit);
    window.clearTimeout(draft?.timer);
    const timer = window.setTimeout(() => sendDraft(definition, router), delay);
    drafts.set(definition, { edits, timer });
    publish();
  } else {
    send(definition, query, options, router);
  }
}

function sendDraft(definition: Search, router: Router) {
  sync();
  const draft = drafts.get(definition);
  if (!draft) return;
  const base = sent?.url.searchParams ?? new URLSearchParams(location.search);
  send(definition, preview(definition, base), draft.edits.at(-1)!.options, router);
}

// Ignore key order when comparing queries, but keep repeated values in order.
function sortedQuery(query: URLSearchParams) {
  const copy = new URLSearchParams(query);
  copy.sort();
  return copy.toString();
}

function send(definition: Search, query: URLSearchParams, options: Options, router: Router) {
  discard(definition);
  const url = new URL(location.href);
  const search = sortedQuery(query);
  const same = sortedQuery(url.searchParams) === search;
  if (sent ? sortedQuery(sent.url.searchParams) === search : same) return publish();
  if (!same) url.search = query.toString();
  const history = same ? "replace" : (options.history ?? "replace");
  const definitions = sent?.definitions ?? new Set<Search>();
  definitions.add(definition);
  const id = ++sequence;
  sent = { id, url, definitions };
  publish();
  startTransition(() => {
    for (const subscriber of subscribers) subscriber.commit(id);
    router[history](url.href, { scroll: false });
  });
}
