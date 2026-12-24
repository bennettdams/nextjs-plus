type Part = string | number;
type Parts = Part | readonly [Part, ...Part[]];
type Definition = { parts: ((...args: never[]) => Parts) | null };

export type CacheTag = string & { readonly "nextjs-plus/server": true };

export function tag(): { parts: null };
export function tag<Args extends unknown[]>(
  parts: (...args: Args) => Parts,
): { parts: (...args: Args) => Parts };
export function tag(parts?: Definition["parts"]): Definition {
  if (arguments.length === 0) return { parts: null };
  if (typeof parts !== "function") throw new TypeError("Expected a cache tag function");
  return { parts };
}

type TagValue<P extends Definition["parts"]> = P extends null
  ? CacheTag
  : (...args: Parameters<NonNullable<P>>) => CacheTag;

type Tags<D extends Record<string, Definition>> = {
  readonly [K in keyof D]: TagValue<D[K]["parts"]>;
};

function encodePart(part: unknown) {
  if (typeof part === "number" && Number.isFinite(part)) return encodeURIComponent(part);
  if (typeof part !== "string" || !part) {
    throw new TypeError("Expected a nonempty string or finite number in a cache tag");
  }
  return encodeURIComponent(part);
}

function checked(value: string): CacheTag {
  if (value.length > 256) {
    throw new RangeError("A cache tag must be at most 256 characters after encoding");
  }
  return value as CacheTag;
}

export function defineCacheTags<D extends Record<string, Definition>>(definitions: D): Tags<D> {
  // An uncomputed __proto__ key sets the prototype instead of defining a tag.
  const prototype: unknown = Object.getPrototypeOf(definitions);
  if (prototype !== Object.prototype && prototype !== null) {
    throw new TypeError("Expected a plain object for cache tag definitions");
  }
  const entries = Reflect.ownKeys(definitions).map((key) => {
    if (typeof key !== "string" || !/^[a-zA-Z0-9_-]+$/.test(key)) {
      throw new TypeError("Cache tag names must use letters, digits, hyphens or underscores");
    }
    const { parts } = definitions[key]!;
    if (parts === null) return [key, checked(key)];
    if (typeof parts !== "function") throw new TypeError("Expected a cache tag definition");

    const build = (...args: never[]) => {
      const value = parts(...args);
      const items = Array.isArray(value) ? value : [value];
      if (!items.length) throw new TypeError("Expected at least one cache tag part");
      return checked(`${key}:${Array.from(items, encodePart).join(":")}`);
    };
    return [key, build];
  });
  return Object.freeze(Object.fromEntries(entries)) as Tags<D>;
}
