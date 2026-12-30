import "server-only";
import type { z } from "zod";
import { formFields, parseFormData } from "../form-data/index.js";
import {
  decodeFormData,
  type FormName,
  type FormSchema,
  type NumberKey,
} from "../form-data/decode.js";
import { describeField } from "../form-data/fields.js";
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

// A Promise must match the async branch, even though it is also an object.
type GuardValue = (object & { then?: never }) | string | number | void;
type Handler<S extends z.ZodObject, R, G> = (
  context: Context<S> & { guard: NoInfer<Exclude<G, ActionFailure>> },
) => R;

type FormOptions<N extends string, G> = {
  /** Fields from number inputs. Pass the same names to useActionForm. */
  nativeNumbers?: readonly N[];
  /** A fixed locale, or a function that reads the user's locale for each submission. */
  locale?: string | (() => string | Promise<string>);
  /** Runs before parsing. Throw or return a failure to stop the submission. */
  guard?: () => G | Promise<G>;
  extra?: never;
};

// A handler can only rely on a guard result if the options require the guard.
type CheckedOptions<N extends string, G> = FormOptions<N, G> &
  (undefined extends G ? unknown : { guard: unknown });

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
  clientLocale?: string,
) => FormPromise<S, R, N>;

export function defineFormAction<
  S extends z.ZodObject,
  R extends HandlerResult,
  N extends NumberKey<S> = never,
  G extends GuardValue = undefined,
>(
  schema: FormSchema<S>,
  ...config:
    [handler: Handler<S, R, G>] | [options: CheckedOptions<N, G>, handler: Handler<S, R, G>]
): (previous: unknown, form: FormData) => FormPromise<S, FormResult<R>, N> {
  const options: FormOptions<N, G> = config.length === 2 ? config[0] : {};
  const handler = config.length === 2 ? config[1] : config[0];
  const names = formFields(schema);
  const { locale, nativeNumbers, guard } = options;
  if ("guard" in options && typeof guard !== "function") {
    throw new TypeError("Expected a form guard function");
  }
  function decoding(locale?: string) {
    return {
      ...(locale !== undefined && { locale }),
      ...(nativeNumbers && { nativeNumbers }),
    };
  }
  // An empty form checks the schema and options now, without parsing any values.
  // A locale function can only run during a request.
  decodeFormData<S>(
    schema,
    new FormData(),
    decoding(typeof locale === "string" ? locale : undefined),
  );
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

  return async (_previous, form, clientLocale?: string) => {
    // Even malformed requests must pass the guard. Never pass it client input.
    const access = guard ? await guard() : undefined;
    if (access === null || typeof access === "boolean") {
      throw new TypeError("A form guard must throw or return a failure to deny access");
    }
    if (isFailure(access)) return { status: access.status, issues: access.issues };
    if (!(form instanceof FormData)) return fail.root("Invalid submission.");
    const userLocale = typeof locale === "function" ? await locale() : locale;
    // The browser's locale can be stale. Only the server chooses the decoder.
    if (clientLocale !== undefined && clientLocale !== userLocale) {
      const shape: Record<string, z.core.$ZodType> = schema.shape;
      for (const [name, value] of form) {
        if (value === "" || !Object.hasOwn(names, name)) continue;
        if (nativeNumbers?.some((key) => key === name)) continue;
        if (describeField(shape[name]!, name).kind === "number") {
          return fail.root("Your number format changed. Check your numbers before saving again.");
        }
      }
    }
    const parsed = parseFormData<S>(schema, form, decoding(userLocale));
    if (!parsed.success) return fail.fromSchema(parsed.error);

    const result = await handler({
      data: parsed.data,
      guard: access as Exclude<G, ActionFailure>,
      fail: scopedFail,
    });
    // Drop extra properties, so a failure sends only its issues to the browser.
    if (result.status === "error") return { status: result.status, issues: result.issues };
    return result as Extract<Awaited<R>, { status: "success" }>;
  };
}

function isFailure(value: GuardValue): value is ActionFailure {
  return (
    typeof value === "object" && "status" in value && value.status === "error" && "issues" in value
  );
}
