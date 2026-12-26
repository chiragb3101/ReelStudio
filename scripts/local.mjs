/** ReelStudio on this computer, for the person sitting at it: AI runs on their own Claude or ChatGPT plan. */
import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const next = fileURLToPath(new URL("../node_modules/next/dist/bin/next", import.meta.url));
const port = process.env.PORT || "3131";
const run = (command, args) => spawnSync(command, args, { cwd: root, stdio: "inherit" }).status === 0;

if (!existsSync(next)) {
  console.error("Run `npm install` first.");
  process.exit(1);
}
// Always, so an update that was pulled in is what runs. It takes a few seconds.
if (!run(process.execPath, [fileURLToPath(new URL("assets.mjs", import.meta.url))]) || !run(process.execPath, [next, "build"])) process.exit(1);
// Only this computer can reach it: it spends its owner's plan.
const server = spawn(process.execPath, [next, "start", "-H", "127.0.0.1", "-p", port], { cwd: root, stdio: "inherit", env: { ...process.env, REELSTUDIO_LOCAL: "1" } });
server.on("exit", (code) => process.exit(code ?? 0));
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => server.kill(s));

const url = `http://localhost:${port}`;
for (let tries = 0; tries < 60; tries++) {
  await new Promise((r) => setTimeout(r, 500));
  if (!(await fetch(url.replace("localhost", "127.0.0.1")).catch(() => null))?.ok) continue;
  console.log(`\n  ReelStudio is at ${url}\n`);
  const [open, ...args] = process.platform === "darwin" ? ["open", url] : process.platform === "win32" ? ["cmd", "/c", "start", "", url] : ["xdg-open", url];
  if (!process.env.NO_OPEN) spawn(open, args, { stdio: "ignore" }).on("error", () => undefined);
  break;
}
