import "server-only";
import type { z } from "zod";
import { formFields, parseFormData } from "../form-data/index.js";
import { decodeFormData, type FormName, type NumberKey } from "../form-data/decode.js";
import { fail, type ActionFailure, type ActionResult } from "./index.js";

// Check each union member separately. Object.keys stringifies numeric keys.
type UnknownFields<E, Name extends string> = E extends unknown
  ? { [K in keyof E]-?: K extends string | number ? (`${K}` extends Name ? never : K) : K }[keyof E]
  : never;

type Context<S extends z.ZodObject> = {
  data: z.output<S>;
  fail: Omit<typeof fail, "fields"> & {
    fields<E extends Record<string, readonly string[]>>(
      errors: E & Record<UnknownFields<E, FormName<S>>, never>,
      rootErrors?: readonly string[],
    ): ActionFailure;
  };
};

type Handler<S extends z.ZodObject, R> = (context: Context<S>) => R;

type FormOptions<N extends string> = {
  /** Fields from number inputs. Pass the same names to useActionForm. */
  nativeNumbers?: readonly N[];
  /** A fixed locale, or a function that reads the user's locale for each submission. */
  locale?: string | (() => string | Promise<string>);
  extra?: never;
};

type Values<S extends z.ZodObject> = [input: z.input<S>, output: z.output<S>];

// The optional markers keep hand-written actions compatible. Check values in
// both directions, and allow additional optional fields only on the server.
// The native numbers must be the same, or both sides could read "1.234" differently.
type FormPromise<S extends z.ZodObject, R, N extends string> = Promise<R> & {
  readonly "nextjs-plus/form"?: (name: FormName<S>, values: Values<S>) => Values<S>;
  readonly "nextjs-plus/nativeNumbers"?: (name: N) => N;
};

type HandlerResult = ActionResult | Promise<ActionResult>;

type FormResult<R extends HandlerResult> =
  Extract<Awaited<R>, { status: "success" }> | ActionFailure;

export type FormStateAction<S extends z.ZodObject, R, N extends string> = (
  previous: NoInfer<R> | null,
  form: FormData,
) => FormPromise<S, R, N>;

export function defineFormAction<
  S extends z.ZodObject,
  R extends HandlerResult,
  N extends NumberKey<S> = never,
>(
  schema: S,
  ...config: [handler: Handler<S, R>] | [options: FormOptions<N>, handler: Handler<S, R>]
): (previous: unknown, form: FormData) => FormPromise<S, FormResult<R>, N> {
  const options = config.length === 2 ? config[0] : {};
  const handler = config.length === 2 ? config[1] : config[0];
  const names = formFields(schema);
  const { locale, nativeNumbers } = options;
  function decoding(locale?: string) {
    return {
      ...(locale !== undefined && { locale }),
      ...(nativeNumbers && { nativeNumbers }),
    };
  }
  // An empty form checks the schema and options now, without parsing any values.
  // A locale function can only run during a request.
  decodeFormData(schema, new FormData(), decoding(typeof locale === "string" ? locale : undefined));
  function checkName(name: string) {
    if (!Object.hasOwn(names, name)) throw new TypeError(`Unknown form field "${name}"`);
  }
  const scopedFail: Context<S>["fail"] = {
    ...fail,
    fields(errors, rootErrors) {
      Object.keys(errors).forEach(checkName);
      return fail.fields(errors, rootErrors);
    },
  };

  return async (_previous, form) => {
    if (!(form instanceof FormData)) return fail.root("Invalid submission.");
    const userLocale = typeof locale === "function" ? await locale() : locale;
    const parsed = parseFormData(schema, form, decoding(userLocale));
    if (!parsed.success) return fail.fromSchema(parsed.error);

    const result = await handler({ data: parsed.data, fail: scopedFail });
    // Drop extra properties, so a failure sends only its issues to the browser.
    if (result.status === "error") return { status: result.status, issues: result.issues };
    return result as Extract<Awaited<R>, { status: "success" }>;
  };
}
