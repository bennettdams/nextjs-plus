import js from "@eslint/js";
import next from "@next/eslint-plugin-next";
import { defineConfig, globalIgnores } from "eslint/config";
import hooks from "eslint-plugin-react-hooks";
import ts from "typescript-eslint";

export default defineConfig(
  globalIgnores([
    "dist/**",
    ".pack/**",
    "**/.next/**",
    "**/next-env.d.ts",
    "**/test-results/**",
    "**/playwright-report/**",
  ]),
  {
    files: ["**/*.mjs"],
    extends: [js.configs.recommended],
    languageOptions: {
      globals: { process: "readonly", console: "readonly", URLSearchParams: "readonly" },
    },
  },
  {
    files: ["**/*.{ts,tsx}"],
    extends: [js.configs.recommended, ts.configs.recommendedTypeChecked],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
  },
  {
    files: ["src/**/*.{ts,tsx}", "examples/todo-app/app/**/*.{ts,tsx}"],
    extends: [hooks.configs.flat.recommended],
  },
  {
    files: ["examples/todo-app/app/**/*.{ts,tsx}"],
    extends: [next.configs["core-web-vitals"]],
    settings: { next: { rootDir: "examples/todo-app" } },
  },
  {
    files: ["examples/todo-app/app/**/*.{ts,tsx}", "examples/todo-app/next.config.ts"],
    ignores: ["examples/todo-app/app/routes.ts", "examples/todo-app/app/(e2e)/routes.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          // Keep the literal types required by PageProps and RouteContext.
          selector: String.raw`Literal[value=/^\x2f/]:not(TSLiteralType > Literal), TemplateElement[value.raw=/^\x2f/]:first-child`,
          message: "Define paths in app/routes.ts and use the route's href() here.",
        },
        {
          selector: "JSXAttribute[name.name='name'] > Literal",
          message: "Use formFields, fieldProps, or the search definition's keys for field names.",
        },
      ],
    },
  },
);
