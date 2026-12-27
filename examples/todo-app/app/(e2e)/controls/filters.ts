// The page also reads these filters on the server. This checks that the shared
// helpers in the client entry work there. In your app, import them from "nextjs-plus".
import { defineSearchParams, param } from "nextjs-plus/client";

export const controlFilters = defineSearchParams({
  q: param.string(),
  tag: param.string(),
  wide: param.boolean(),
});
