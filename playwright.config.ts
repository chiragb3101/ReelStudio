import { defineConfig } from "@playwright/test";

const PORT = 3210;

export default defineConfig({
  testDir: "e2e",
  timeout: 180_000,
  fullyParallel: false,
  workers: 1,
  use: {
    baseURL: `http://localhost:${PORT}`,
    // Real Chrome: Playwright's own Chromium has no H.264 encoder.
    channel: "chrome",
    permissions: ["camera", "microphone"],
    launchOptions: {
      args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
    },
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
    { name: "phone", use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } },
  ],
  webServer: {
    command: `npx next start -p ${PORT}`,
    port: PORT,
    // The journey must work for someone who configured nothing.
    env: { OPENROUTER_API_KEY: "", ELEVENLABS_API_KEY: "" },
  },
});
