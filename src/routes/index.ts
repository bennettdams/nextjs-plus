import type { Route } from "next";
import { z } from "zod";
import type { InferSearchParams } from "../search-params/index.js";
import type { Source } from "../search-params/parse.js";
import {
  readArgs,
  type PathInput,
  type ParsePathArgs,
  type GeneratedPath,
  type ParseArgs,
  type RouteInput,
} from "./inputs.js";
import { compileParams, type PathFields, type PathValues } from "./params.js";
import { compilePath, type Params } from "./path.js";

type Search = {
  serialize(values: Record<string, unknown>): URLSearchParams;
  parse(input: Source, options?: { onInvalid: "throw" | "fallback" }): unknown;
};

type PathArgs<T> = keyof T extends never ? [] : object extends T ? [params?: T] : [params: T];

// A union of templates must retain each template's calling convention.
type Definition<P extends string, D extends Search | undefined, F = undefined> = P extends string
  ? RouteForPath<P, D, F>
  : never;
type RouteForPath<
  P extends string,
  D extends Search | undefined,
  F,
  T = PathValues<P, F>,
> = (D extends Search
  ? {
      href(...args: [...PathArgs<T>, search?: Parameters<D["serialize"]>[0]]): Route;
      parseSearchParams(...args: ParseArgs<P>): Promise<InferSearchParams<D>>;
    }
  : { href(...args: PathArgs<T>): Route }) &
  (F extends PathFields ? { parseParams(...args: ParsePathArgs<P>): Promise<T> } : unknown);

type WithParams<P extends string, F extends PathFields, D extends Search | undefined> = {
  params: F &
    (keyof Params<P> extends never ? never : Record<keyof Params<P>, PathFields[string]>) &
    Record<Exclude<keyof F, keyof Params<P>>, never>;
  search?: D;
} & (D extends Search ? { search: D } : unknown);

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
  options?: { params?: undefined; typedRoutes?: true; search?: undefined },
): Definition<P, undefined>;
export function route<P extends GeneratedPath, D extends Search | undefined>(
  path: P,
  options: { params?: undefined; search: D; typedRoutes?: true },
): Definition<P, D>;
export function route<P extends `/${string}`>(
  path: P,
  options: { params?: undefined; typedRoutes: false; search?: undefined },
): Definition<P, undefined>;
export function route<P extends `/${string}`, D extends Search | undefined>(
  path: P,
  options: { params?: undefined; search: D; typedRoutes: false },
): Definition<P, D>;
export function route<
  P extends `/${string}`,
  F extends PathFields,
  D extends Search | undefined = undefined,
>(path: P, options: WithParams<NoInfer<P>, F, D> & { typedRoutes: false }): Definition<P, D, F>;
// TypeScript only explains the last overload. Keep a generated path here so that a
// wrong path is reported as such, not as a missing typedRoutes: false.
export function route<
  P extends GeneratedPath,
  F extends PathFields,
  D extends Search | undefined = undefined,
>(path: P, options: WithParams<NoInfer<P>, F, D> & { typedRoutes?: true }): Definition<P, D, F>;
export function route(
  path: string,
  {
    search,
    params,
  }: { params?: PathFields | undefined; search?: Search | undefined; typedRoutes?: boolean } = {},
) {
  const { build, parameters } = compilePath(path);
  const dynamic = parameters.length > 0;
  const parse = params === undefined ? undefined : compileParams(path, parameters, params);

  function href(...args: Record<string, unknown>[]) {
    const result = parse?.(args[0] ?? {}, "write");
    if (result?.error) throw result.error;
    const pathname = build(result?.data ?? (dynamic ? args[0] : undefined));
    const values = args[dynamic ? 1 : 0];
    return withQuery(pathname, values && search?.serialize(values));
  }

  const methods = parse
    ? {
        href,
        async parseParams(...args: PathInput) {
          const { context, options, encoding } = readArgs(args);
          const result = parse(await context.params, encoding);
          if (!result.error) return result.data;
          if (options?.onInvalid === "throw") throw result.error;
          const { notFound } = await import("next/navigation");
          return notFound();
        },
      }
    : { href };
  if (!search) return methods;
  return {
    ...methods,
    async parseSearchParams(...args: RouteInput) {
      const { request, context, options, encoding } = readArgs(args);
      const source = request ? request.nextUrl.searchParams : await context.searchParams;
      const { onInvalid = "redirect" } = options ?? {};
      if (onInvalid !== "redirect") return search.parse(source, { onInvalid });
      try {
        return search.parse(source, { onInvalid: "throw" });
      } catch (error) {
        if (!(error instanceof z.ZodError)) throw error;
        const query = correct(source, error);
        // Only a redirect needs the path parameters. Leave them untouched on valid reads.
        const pathname = build(dynamic ? await context.params : undefined, encoding);
        // Leave out ".js" here. Next.js maps the bare name to its server build, and
        // "next/navigation.js" makes redirects in Route Handlers return HTTP 500.
        const { redirect } = await import("next/navigation");
        redirect(withQuery(pathname, query));
      }
    },
  };
}
