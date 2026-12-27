import type { NextRequest } from "next/server.js";
import type { Source } from "../search-params/parse.js";
import type { Params } from "./path.js";

type SearchOptions = { onInvalid?: "redirect" | "fallback" | "throw" };
type PathOptions = { onInvalid?: "notFound" | "throw" };
type IncomingParams = Record<string, unknown>;
type Query = { searchParams: Source | Promise<Source> };
type Context<T> = { params: T | Promise<T> };

// Next only declares RouteContext when there is a Route Handler, and PageProps
// after type generation. Without them these empty interfaces infer unknown, so
// Extract contributes no paths instead of accepting any string.
declare global {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type, @typescript-eslint/no-unused-vars
  interface PageProps<AppRoute> {}
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type, @typescript-eslint/no-unused-vars
  interface RouteContext<AppRouteHandlerRoute> {}
}
type PagePath = never extends PageProps<infer Path> ? Extract<Path, string> : never;
type HandlerPath = never extends RouteContext<infer Path> ? Extract<Path, string> : never;
export type GeneratedPath = PagePath | HandlerPath;

type PageArgs<Props, Options> = [props: Props, options?: Options];
type HandlerArgs<C, Options> = [request: NextRequest, context: C, options?: Options];
type PageParams<P extends string> = keyof Params<P> extends never
  ? unknown
  : Context<Params<P, string, string[]>>;

// For an ungenerated path, either call can supply the template's parameters.
type Args<P extends string, Props, Options> = P extends PagePath
  ? PageArgs<Props, Options>
  : P extends HandlerPath
    ? HandlerArgs<RouteContext<P>, Options>
    : | PageArgs<Props, Options>
      | HandlerArgs<{ params: Promise<Params<P, string, string[]>> }, Options>;

export type ParseArgs<P extends string> = Args<P, PageParams<P> & Query, SearchOptions>;
export type ParsePathArgs<P extends string> = Args<P, PageParams<P> & Partial<Query>, PathOptions>;

type HandlerInput<O> = HandlerArgs<{ params: Promise<IncomingParams> }, O>;
export type RouteInput =
  PageArgs<Query & Partial<Context<IncomingParams>>, SearchOptions> | HandlerInput<SearchOptions>;
export type PathInput = PageArgs<Context<IncomingParams>, PathOptions> | HandlerInput<PathOptions>;

function isHandler<Props extends object, C, Options>(
  args: PageArgs<Props, Options> | HandlerArgs<C, Options>,
): args is HandlerArgs<C, Options> {
  return "nextUrl" in args[0];
}

export function readArgs<Props extends object, C, Options>(
  args: PageArgs<Props, Options> | HandlerArgs<C, Options>,
) {
  if (isHandler(args)) {
    // Next.js has already decoded each segment in context.params.
    const [request, context, options] = args;
    return { request, context, options, encoding: "raw" } as const;
  }
  // Page props carry encoded segments, including literal percent escapes.
  const [context, options] = args;
  return { request: undefined, context, options, encoding: "encoded" } as const;
}
