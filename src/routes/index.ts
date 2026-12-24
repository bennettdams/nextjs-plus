import type { Route } from "next";
import { z } from "zod";
import type { InferSearchParams } from "../search-params/index.js";
import type { Source } from "../search-params/parse.js";
import { readRouteInput, type GeneratedPath, type ParseArgs, type RouteInput } from "./inputs.js";
import { compilePath, type Params } from "./path.js";

type Search = {
  serialize(values: Record<string, unknown>): URLSearchParams;
  parse(input: Source, options?: { onInvalid: "throw" | "fallback" }): unknown;
};

type PathArgs<P extends string> = keyof Params<P> extends never
  ? []
  : object extends Params<P>
    ? [params?: Params<P>]
    : [params: Params<P>];

// A union of templates must retain each template's calling convention.
// Applying keyof to their combined params would discard non-shared keys.
type Definition<P extends string, D extends Search | undefined> = P extends string
  ? RouteForPath<P, D>
  : never;
type RouteForPath<P extends string, D extends Search | undefined> = D extends Search
  ? {
      href(...args: [...PathArgs<P>, search?: Parameters<D["serialize"]>[0]]): Route;
      parseSearchParams(...args: ParseArgs<P>): Promise<InferSearchParams<D>>;
    }
  : { href(...args: PathArgs<P>): Route };

function withQuery(path: string, query?: URLSearchParams) {
  return query?.size ? `${path}?${query}` : path;
}

function correct(source: Source, error: z.ZodError) {
  const query = new URLSearchParams();
  if (source instanceof URLSearchParams) {
    for (const [key, value] of source) query.append(key, value);
  } else {
    for (const [key, raw] of Object.entries(source)) {
      if (typeof raw === "string") query.append(key, raw);
      else if (raw) for (const value of raw) query.append(key, value);
    }
  }
  const before = query.size;
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (typeof key === "string") query.delete(key);
  }
  if (query.size === before) throw error;
  return query;
}

export function route<P extends GeneratedPath>(
  path: P,
  options?: { typedRoutes?: true; search?: undefined },
): Definition<P, undefined>;
export function route<P extends GeneratedPath, D extends Search | undefined>(
  path: P,
  options: { search: D; typedRoutes?: true },
): Definition<P, D>;
export function route<P extends `/${string}`>(
  path: P,
  options: { typedRoutes: false; search?: undefined },
): Definition<P, undefined>;
export function route<P extends `/${string}`, D extends Search | undefined>(
  path: P,
  options: { search: D; typedRoutes: false },
): Definition<P, D>;
export function route(
  path: string,
  { search }: { search?: Search | undefined; typedRoutes?: boolean } = {},
) {
  const { build, dynamic } = compilePath(path);

  function href(...args: Record<string, unknown>[]) {
    const pathname = build(dynamic ? args[0] : undefined);
    const values = args[dynamic ? 1 : 0];
    return withQuery(pathname, values && search?.serialize(values));
  }

  if (!search) return { href };
  return {
    href,
    async parseSearchParams(...args: RouteInput) {
      const { searchParams, context, paramEncoding, options } = readRouteInput(args);
      const source = await searchParams;
      const { onInvalid = "redirect" } = options ?? {};
      if (onInvalid !== "redirect") return search.parse(source, { onInvalid });
      try {
        return search.parse(source, { onInvalid: "throw" });
      } catch (error) {
        if (!(error instanceof z.ZodError)) throw error;
        const query = correct(source, error);
        // Only a redirect needs the path parameters. Leave them untouched on valid reads.
        const pathname = build(dynamic ? await context.params : undefined, paramEncoding);
        // Leave out ".js" here. Next.js maps the bare name to its server build, and
        // "next/navigation.js" makes redirects in Route Handlers return HTTP 500.
        const { redirect } = await import("next/navigation");
        redirect(withQuery(pathname, query));
      }
    },
  };
}
