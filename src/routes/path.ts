type Segment = string | number;
export type ParamEncoding = "raw" | "encoded";
type Parts = readonly [Segment, ...Segment[]];

export type Params<
  Path extends string,
  One = Segment,
  Many = Parts,
> = Path extends `${infer Head}/${infer Tail}`
  ? Params<Head, One, Many> & Params<Tail, One, Many>
  : Path extends `[[...${infer Key}]]`
    ? { [K in Key]?: Many }
    : Path extends `[...${infer Key}]`
      ? { [K in Key]: Many }
      : Path extends `[${infer Key}]`
        ? { [K in Key]: One }
        : unknown;

function encode(value: unknown, key: string, encoding: ParamEncoding) {
  if (typeof value !== "string" && typeof value !== "number") {
    throw new TypeError(`Expected a string or number for "${key}"`);
  }
  // Check for traversal on the decoded value before encoding the final URL.
  const text = encoding === "encoded" ? decodeURIComponent(String(value)) : String(value);
  if (!text || text === "." || text === "..") {
    throw new TypeError(`Invalid path segment for "${key}"`);
  }
  return encodeURIComponent(text);
}

export function compilePath(path: string) {
  if (!path.startsWith("/") || /[?#\\\s]/.test(path)) {
    throw new TypeError("Expected an absolute app path");
  }
  const segments = path === "/" ? [] : path.slice(1).split("/");
  const parts = segments.map((segment) => {
    const optional = /^\[\[\.\.\.([^[\]]+)\]\]$/.exec(segment);
    if (optional) return { key: optional[1]!, many: true, optional: true };
    const param = /^\[(\.\.\.)?([^[\]]+)\]$/.exec(segment);
    // Without a key the optional prefix can backtrack and match "..." as a name.
    if (param && segment !== "[...]") return { key: param[2]!, many: !!param[1], optional: false };
    if (!segment || /[[\]]/.test(segment) || /^\.{1,2}$/.test(decodeURIComponent(segment))) {
      throw new TypeError(`Invalid route path "${path}"`);
    }
    return segment;
  });

  return {
    parameters: parts.filter((part) => typeof part !== "string"),
    build(this: void, params: Record<string, unknown> = {}, encoding: ParamEncoding = "raw") {
      const result: string[] = [];
      for (const part of parts) {
        if (typeof part === "string") {
          result.push(part);
          continue;
        }
        const { key, many, optional } = part;
        const value = Object.hasOwn(params, key) ? params[key] : undefined;
        if (optional && value === undefined) continue;
        if (!many) {
          result.push(encode(value, key, encoding));
          continue;
        }
        if (!Array.isArray(value) || !value.length) {
          throw new TypeError(`Expected a nonempty array for "${key}"`);
        }
        for (const item of value) result.push(encode(item, key, encoding));
      }
      return "/" + result.join("/");
    },
  };
}
