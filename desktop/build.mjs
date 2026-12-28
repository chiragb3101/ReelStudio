/** Builds the Mac app into build/desktop. Run with `npm run desktop`. */
import { spawnSync } from "node:child_process";
import { cp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { Arch, build, Platform } from "electron-builder";

const here = import.meta.dirname;
const root = join(here, "..");
const out = join(root, "build/desktop");
const server = join(out, "server");

const made = spawnSync("npm", ["run", "build"], { cwd: root, stdio: "inherit", env: { ...process.env, REELSTUDIO_DESKTOP: "1" } });
if (made.status !== 0) process.exit(1);

await rm(out, { recursive: true, force: true });
// Only what the server runs on. Next also puts the whole project there, with the .env files that hold
// this computer's keys, and the app goes to other people.
for (const name of ["server.js", "package.json", ".next", "node_modules", "skills"]) {
  await cp(join(root, ".next/standalone", name), join(server, name), {
    recursive: true,
    verbatimSymlinks: true,
    // Pictures are never resized on the server, and sharp only runs on the kind of Mac it was installed on.
    filter: (path) => !/node_modules\/(@img|sharp)(\/|$)/.test(path),
  });
}
await cp(join(root, ".next/static"), join(server, ".next/static"), { recursive: true });
await cp(join(root, "public"), join(server, "public"), { recursive: true });
// Next notes where it was built, which names the person who built it.
for (const name of ["server.js", ".next/required-server-files.json"]) {
  const file = join(server, name);
  await writeFile(file, (await readFile(file, "utf8")).replaceAll(root, "/ReelStudio"));
}
const secret = (await readdir(server, { recursive: true })).find((path) => basename(path).startsWith(".env"));
if (secret) throw new Error(`${secret} must not be shipped`);

const files = await build({
  projectDir: here,
  targets: Platform.MAC.createTarget("dmg", Arch.arm64, Arch.x64),
  publish: "never",
  config: {
    appId: "studio.reel.desktop",
    productName: "ReelStudio",
    directories: { output: out, buildResources: here },
    files: ["main.mjs", "preload.cjs", "package.json"],
    // The packager leaves out a node_modules folder unless it is asked for by name.
    extraResources: [
      { from: server, to: "server", filter: ["**/*"] },
      { from: join(server, "node_modules"), to: "server/node_modules", filter: ["**/*"] },
    ],
    // So the app cannot be used to run any other program with what people allowed it.
    electronFuses: { runAsNode: false, enableNodeOptionsEnvironmentVariable: false, enableNodeCliInspectArguments: false, onlyLoadAppFromAsar: true },
    mac: {
      category: "public.app-category.video",
      icon: "icon.png",
      // Signed for this computer only, never with a certificate that happens to be in the keychain.
      identity: "-",
      hardenedRuntime: false,
      gatekeeperAssess: false,
      extendInfo: {
        NSCameraUsageDescription: "ReelStudio uses the camera to film your shots.",
        NSMicrophoneUsageDescription: "ReelStudio uses the microphone to record what you say.",
      },
    },
    dmg: { title: "ReelStudio" },
    artifactName: "ReelStudio-${version}-${arch}.dmg",
  },
});
console.log(files.filter((f) => f.endsWith(".dmg")).join("\n"));
