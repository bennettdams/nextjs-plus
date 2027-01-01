import type { z } from "zod";

export type DraftSchema = z.ZodType<unknown, Record<string, unknown>>;

// A loose object or catchall adds an index signature that would absorb the
// declared keys. Keep the index signature only for records, which declare none.
type DeclaredKey<D> = keyof { [K in keyof D as string extends K ? never : K]: D[K] };
type NamedKey<D> = [DeclaredKey<D>] extends [never] ? keyof D : DeclaredKey<D> & keyof D;
export type DraftKey<D> = Exclude<NamedKey<D> & string, `$ACTION_${string}`>;

// Distribute over discriminated unions so paths into either variant work.
// Treat dates, files, maps and sets as leaves and bound recursion for recursive schemas.
type Paths<T, Depth extends unknown[] = []> = Depth["length"] extends 10
  ? never
  : T extends Date | Blob | ReadonlyMap<unknown, unknown> | ReadonlySet<unknown>
    ? never
    : T extends readonly (infer Row)[]
      ? [number] | [number, ...Paths<Row, [...Depth, unknown]>]
      : T extends object
        ? {
            [K in DraftKey<T>]: [K] | [K, ...Paths<T[K], [...Depth, unknown]>];
          }[DraftKey<T>]
        : never;

export type FieldPath<D> = Readonly<Paths<D>>;
export type Field<D> = DraftKey<D> | FieldPath<D>;
export type TextKey<D> = {
  [K in DraftKey<D>]-?: D[K] extends string ? (string extends D[K] ? K : never) : never;
}[DraftKey<D>];

type ArrayKeys<D> = {
  [
    K in DraftKey<D> as [NonNullable<D[K]>] extends [never]
      ? never
      : NonNullable<D[K]> extends readonly unknown[]
        ? K
        : never
  ]?: NonNullable<D[K]> extends readonly (infer Row)[] ? (row: Row) => string | number : never;
};

export type RowKeys<D> = keyof ArrayKeys<D> extends never ? never : ArrayKeys<D>;
