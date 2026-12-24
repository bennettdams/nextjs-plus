import type { NextRequest } from "next/server.js";
import type { Source } from "../search-params/parse.js";
import type { Params } from "./path.js";

type ParseOptions = { onInvalid?: "redirect" | "fallback" | "throw" };
type IncomingParams = Record<string, unknown>;

// Pages pass (props, options?). Only dynamic pages need params for redirects.
type PagePath = never extends PageProps<infer Path> ? Extract<Path, string> : never;
type PageArgs<Context> = [
  props: { searchParams: Source | Promise<Source> } & Context,
  options?: ParseOptions,
];
type PageInput = PageArgs<{ params?: IncomingParams | Promise<IncomingParams> }>;
type PageArgsFor<P extends string> = PageArgs<
  keyof Params<P> extends never
    ? unknown
    : { params: Params<P, string, string[]> | Promise<Params<P, string, string[]>> }
>;

// API endpoints pass (request, context, options?). Next only declares
// RouteContext when there is a Route Handler, and PageProps after type generation.
// Without them these empty interfaces infer unknown, so Extract contributes no
// paths. route() then rejects every path instead of accepting any string.
declare global {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type, @typescript-eslint/no-unused-vars
  interface PageProps<AppRoute> {}
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type, @typescript-eslint/no-unused-vars
  interface RouteContext<AppRouteHandlerRoute> {}
}
type HandlerPath = never extends RouteContext<infer Path> ? Extract<Path, string> : never;
type HandlerArgs<Context> = [request: NextRequest, context: Context, options?: ParseOptions];
type HandlerInput = HandlerArgs<{ params: Promise<IncomingParams> }>;

// The generated template determines which call TypeScript accepts.
// For an ungenerated path, either call can supply the template's parameters.
export type GeneratedPath = PagePath | HandlerPath;
export type ParseArgs<P extends string> = P extends PagePath
  ? PageArgsFor<P>
  : P extends HandlerPath
    ? HandlerArgs<RouteContext<P>>
    : PageArgsFor<P> | HandlerArgs<{ params: Promise<Params<P, string, string[]>> }>;

export type RouteInput = PageInput | HandlerInput;

function isHandler(args: RouteInput): args is HandlerInput {
  return "nextUrl" in args[0];
}

// Both query formats already contain decoded values. Only the path parameters
// differ, so keep that distinction here and share the search parser.
export function readRouteInput(args: RouteInput) {
  if (isHandler(args)) {
    // Next.js has already decoded each segment in context.params.
    const [request, context, options] = args;
    return {
      searchParams: request.nextUrl.searchParams,
      context,
      paramEncoding: "raw",
      options,
    } as const;
  }

  // Page props carry encoded segments, including literal percent escapes.
  const [props, options] = args;
  return {
    searchParams: props.searchParams,
    context: props,
    paramEncoding: "encoded",
    options,
  } as const;
}
