// Everything in this route group exists only for the browser tests in e2e/.
// The parentheses keep the folder out of the URL. Skip it when reading the example.
import { route } from "nextjs-plus/routes";
import { controlFilters } from "./controls/filters";

export const e2eRoutes = {
  controls: route("/controls", { search: controlFilters }),
  formDataApi: route("/api/form-data"),
};
