import { parseFormData } from "nextjs-plus/form-data";
import { fields, todo } from "../../form-data/schema";

export async function POST(request: Request) {
  const result = parseFormData(todo, await request.formData(), {
    locale: "de-DE",
    nativeNumbers: [fields.priority],
  });
  if (!result.success) {
    return Response.json(
      result.error.issues.map((issue) => issue.path),
      { status: 400 },
    );
  }
  const { attachment, ...values } = result.data;
  return Response.json({
    ...values,
    attachment: attachment ? { name: attachment.name, size: attachment.size } : null,
  });
}
