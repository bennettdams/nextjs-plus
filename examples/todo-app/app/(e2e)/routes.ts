// Everything in this route group exists only for the browser tests in e2e/.
// The parentheses keep the folder out of the URL. Skip it when reading the example.
import { param, route } from "nextjs-plus";
import { z } from "zod";
import { controlFilters } from "./controls/filters";

// Exported to check that apps emitting declarations can share path fields.
export const pageParams = { page: param.number(z.number().int().positive()) };

export const e2eRoutes = {
  controls: route("/controls", { search: controlFilters }),
  page: route("/pages/[page]", { params: pageParams }),
  pageApi: route("/api/pages/[page]", { params: pageParams }),
  formDataApi: route("/api/form-data"),
};
