import { expectTypeOf } from "vitest";
import { z } from "zod";
import { formFields, parseFormData } from "nextjs-plus";

const schema = z.strictObject({
  labels: z.array(z.enum(["work", "home"])).readonly(),
  page: z.number().nullable(),
  done: z.boolean().default(false),
  attachment: z.file().optional(),
  author: z.string().brand<"User">(),
  length: z.string().transform((text) => text.length),
});

export const fields = formFields(schema);
expectTypeOf(fields.attachment).toEqualTypeOf<"attachment">();
// @ts-expect-error Field names are read-only.
fields.page = "page";
// @ts-expect-error Undeclared names are not available.
void fields.name;

declare const data: FormData;
const indexed = z.object({ 0: z.number(), $ACTION_1: z.string().optional() });
const indexedFields = formFields(indexed);
expectTypeOf(indexedFields[0]).toEqualTypeOf<"0">();
parseFormData(indexed, data, { nativeNumbers: [indexedFields[0]] });
parseFormData(indexed, data, { extra: { 0: 1 } });
// @ts-expect-error Framework metadata cannot be supplied as a trusted value.
parseFormData(indexed, data, { extra: { $ACTION_1: "ignored" } });
// @ts-expect-error Loose objects still require declared extra fields.
parseFormData(z.looseObject({ id: z.string() }), data, { extra: { admin: true } });
// @ts-expect-error An empty object has no declared fields.
parseFormData(z.object({}), data, { extra: { admin: true } });
// @ts-expect-error Framework metadata cannot name a form control.
void indexedFields.$ACTION_1;

export const result = parseFormData(schema, data, {
  extra: { author: "me", length: "abc" },
  locale: "de-DE",
  nativeNumbers: ["page"],
});
if (result.success) {
  expectTypeOf(result.data).toEqualTypeOf<z.output<typeof schema>>();
  expectTypeOf(result.data.labels).toEqualTypeOf<readonly ("work" | "home")[]>();
  expectTypeOf(result.data.done).toEqualTypeOf<boolean>();
  expectTypeOf(result.data.length).toEqualTypeOf<number>();
  expectTypeOf(result.data.page).toEqualTypeOf<number | null>();
} else {
  expectTypeOf(result.error).toEqualTypeOf<z.ZodError<z.output<typeof schema>>>();
}
// @ts-expect-error Check success before accessing values.
void result.data.page;
// @ts-expect-error Extras must match the input side of a pipe.
parseFormData(schema, data, { extra: { length: 5 } });
// @ts-expect-error Extras must be declared.
parseFormData(schema, data, { extra: { admin: true } });
// @ts-expect-error Misspelled field.
parseFormData(schema, data, { nativeNumbers: ["pages"] });
// @ts-expect-error The transform reads text even though it returns a number.
parseFormData(schema, data, { nativeNumbers: ["length"] });
// @ts-expect-error The array contains strings.
parseFormData(schema, data, { nativeNumbers: ["labels"] });
const estimate = z.object({
  amounts: z.array(z.number().nullable()).readonly().optional(),
  cost: z.number().transform(String),
  priority: z.literal(1).default(1),
  quantity: z.coerce.number(),
});
parseFormData(estimate, data, { nativeNumbers: ["amounts", "cost", "priority", "quantity"] });
const unsupported = z.object({
  nested: z.array(z.array(z.number())),
  choice: z.union([z.literal(1), z.literal(2)]),
  fallback: z.number().catch(1),
});
// @ts-expect-error Nested arrays cannot be decoded from repeated fields.
parseFormData(unsupported, data, { nativeNumbers: ["nested"] });
// @ts-expect-error Numeric unions are unsupported.
parseFormData(unsupported, data, { nativeNumbers: ["choice"] });
// @ts-expect-error A catch wrapper has no supported decoder.
parseFormData(unsupported, data, { nativeNumbers: ["fallback"] });
// @ts-expect-error A form requires a Zod object.
formFields(z.string());
// @ts-expect-error URLSearchParams is not FormData.
parseFormData(schema, new URLSearchParams());

// @ts-expect-error Nested arrays cannot be decoded even without nativeNumbers.
parseFormData(z.object({ values: z.array(z.array(z.string()).readonly()).optional() }), data);
// @ts-expect-error The input side of this pipe is a transform.
parseFormData(z.object({ text: z.preprocess(String, z.string()) }), data);
// @ts-expect-error Optional wrappers do not make a union decodable.
parseFormData(z.object({ choice: z.union([z.number(), z.string()]).nullish() }), data);
// @ts-expect-error A single field cannot mix literal kinds.
parseFormData(z.object({ choice: z.literal(["none", 1]) }), data);
const authored = z.object({ title: z.string(), author: z.object({ id: z.number() }) });
// @ts-expect-error The browser cannot supply a nested author.
parseFormData(authored, data);
// @ts-expect-error Supplying an unrelated value still leaves the author undecodable.
parseFormData(authored, data, { extra: { title: "Test" } });
// Trusted values bypass decoding but still go through Zod.
parseFormData(authored, data, { extra: { author: { id: 1 } } });
