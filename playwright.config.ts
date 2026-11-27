import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  timeout: 90000,
  expect: { timeout: 10000 },
  use: {
    baseURL: process.env.PLAYROOM_URL ?? "http://127.0.0.1:3001",
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1920, height: 1080 },
      },
    },
    { name: "webkit-phone", use: { ...devices["iPhone 13"] } },
  ],
  reporter: [["list"]],
  outputDir: "test-results",
});
