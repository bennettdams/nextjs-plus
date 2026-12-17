import { defineConfig } from "@playwright/test";
import { fileURLToPath } from "node:url";

const baseURL = "http://127.0.0.1:3210";
// const browsers = ["chromium", "firefox", "webkit"] as const;
const browsers = ["chromium"] as const;

export default defineConfig({
  testDir: "./tests",
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: { baseURL, trace: "retain-on-failure" },
  projects: browsers.map((browserName) => ({ name: browserName, use: { browserName } })),
  webServer: {
    command: "npm run start -- --hostname 127.0.0.1 --port 3210",
    cwd: fileURLToPath(new URL("./app/", import.meta.url)),
    url: baseURL + "/todos",
    reuseExistingServer: false,
  },
});
