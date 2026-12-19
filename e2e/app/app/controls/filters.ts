import { defineSearchParams, sp } from "nextjs-plus/search-params";

export const controlFilters = defineSearchParams({
  q: sp.string(),
  tag: sp.string(),
  wide: sp.boolean(),
});
