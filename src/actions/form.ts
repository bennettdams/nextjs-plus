import "server-only";
import type { z } from "zod";
import type { DraftKey, DraftSchema, FieldPath } from "./paths.js";
import { fail, failureAt, type ActionFailure, type ActionResult } from "./index.js";

// Check each union member separately. Object.keys stringifies numeric keys.
type UnknownFields<E, Name extends string> = E extends unknown
  ? { [K in keyof E]-?: K extends string | number ? (`${K}` extends Name ? never : K) : K }[keyof E]
  : never;

type Context<S extends DraftSchema> = {
  data: z.output<S>;
  fail: Omit<typeof fail, "fields"> & {
    at(path: FieldPath<z.input<S>>, message: string): ActionFailure;
    fields<E extends Record<string, readonly string[]>>(
      errors: E & Record<UnknownFields<E, DraftKey<z.input<S>>>, never>,
      rootErrors?: readonly string[],
    ): ActionFailure;
  };
};

// A Promise must match the async branch, even though it is also an object.
type GuardValue = (object & { then?: never }) | string | number | void;
type Handler<S extends DraftSchema, R, G> = (
  context: Context<S> & { guard: NoInfer<Exclude<G, ActionFailure>> },
) => R;

type FormOptions<G> = {
  guard?: () => G | Promise<G>;
};

type CheckedOptions<G> = FormOptions<G> & (undefined extends G ? unknown : { guard: unknown });

// The optional marker survives withCallbacks. Check both sides of a transform,
// while allowing additional optional fields on the server and handwritten actions.
type FormPromise<D, O, R> = Promise<R> & {
  readonly "nextjs-plus/form"?: (name: DraftKey<D>, values: [D, O]) => [D, O];
};

type HandlerResult = ActionResult | Promise<ActionResult>;
type FormResult<R extends HandlerResult> =
  Extract<Awaited<R>, { status: "success" }> | ActionFailure;

export type FormAction<D, O, R> = (draft: D) => FormPromise<D, O, R>;

export function defineFormAction<
  S extends DraftSchema,
  R extends HandlerResult,
  G extends GuardValue = undefined,
>(
  schema: S,
  ...config: [handler: Handler<S, R, G>] | [options: CheckedOptions<G>, handler: Handler<S, R, G>]
): (draft: z.input<S>) => FormPromise<z.input<S>, z.output<S>, FormResult<R>> {
  const options: FormOptions<G> = config.length === 2 ? config[0] : {};
  const handler = config.length === 2 ? config[1] : config[0];
  const { guard } = options;
  if ("guard" in options && typeof guard !== "function") {
    throw new TypeError("Expected a form guard function");
  }
  // An object transform may not expose its input shape at runtime.
  function checkName(name: string) {
    if (
      name.startsWith("$ACTION_") ||
      ("shape" in schema && !Object.hasOwn(schema.shape as object, name))
    ) {
      throw new TypeError(`Unknown form field "${name}"`);
    }
  }
  const scopedFail: Context<S>["fail"] = {
    ...fail,
    fields(errors, rootErrors) {
      Object.keys(errors).forEach(checkName);
      return fail.fields(errors, rootErrors);
    },
    at(path, message) {
      if (typeof path[0] === "string") checkName(path[0]);
      return failureAt(path, message);
    },
  };

  return async (draft) => {
    const access = guard ? await guard() : undefined;
    if (access === null || typeof access === "boolean") {
      throw new TypeError("A form guard must throw or return a failure to deny access");
    }
    if (isFailure(access)) return { status: access.status, issues: access.issues };
    if (
      !draft ||
      typeof draft !== "object" ||
      (Object.getPrototypeOf(draft) !== Object.prototype && Object.getPrototypeOf(draft) !== null)
    ) {
      return fail.root("Invalid submission.");
    }
    const parsed = schema.safeParse(draft);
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
