// The page also reads these filters on the server. This checks that the shared
// helpers in the client entry work there. In your app, import them from "nextjs-plus".
import { defineSearchParams, sp } from "nextjs-plus/client";

export const controlFilters = defineSearchParams({
  q: sp.string(),
  tag: sp.string(),
  wide: sp.boolean(),
});
