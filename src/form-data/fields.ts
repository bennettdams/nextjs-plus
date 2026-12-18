import { z } from "zod";

type Kind = "string" | "number" | "boolean" | "date" | "file";
export type Field = { kind: Kind; nullable: boolean; multiple: boolean; rejectBlank?: boolean };

// Inspect the input side only. Calling parse to probe a wrapper would also
// run user defaults, refinements and transforms before validating the form.
export function describeField(schema: z.core.$ZodType, name: string): Field {
  let nullable = false;
  let multiple = false;
  let requiredItem = false;
  for (;;) {
    const def = (schema as z.core.$ZodTypes)._zod.def;
    switch (def.type) {
      case "nullable":
        nullable = true;
        schema = def.innerType;
        continue;
      case "optional":
      case "default":
      case "prefault":
      case "readonly":
      case "nonoptional":
        schema = def.innerType;
        continue;
      case "pipe":
        schema = def.in;
        continue;
      case "array":
        if (multiple) throw new TypeError(`Nested array at form field "${name}"`);
        multiple = true;
        nullable = false;
        schema = def.element;
        requiredItem = schema._zod.optin === undefined;
        continue;
      case "boolean":
        // An array slot reaches z.coerce.boolean() as undefined, which becomes false.
        return { kind: def.type, nullable, multiple, rejectBlank: requiredItem && !!def.coerce };
      case "string":
      case "number":
      case "date":
      case "file":
        return { kind: def.type, nullable, multiple };
      case "literal":
      case "enum": {
        // TypeScript numeric enums also contain reverse mappings such as 0: "Low".
        const choices =
          def.type === "literal" ? def.values : z.core.util.getEnumValues(def.entries);
        const kind = typeof choices[0];
        if (
          (kind === "string" || kind === "number" || kind === "boolean") &&
          choices.every((value) => typeof value === kind)
        ) {
          return { kind, nullable, multiple };
        }
      }
    }
    throw new TypeError(`Unsupported Zod schema "${def.type}" at form field "${name}"`);
  }
}
