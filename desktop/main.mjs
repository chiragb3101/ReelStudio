/** ReelStudio as an app: starts its server on this computer, for this computer only, and shows it in a window. */
import { execFile } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { homedir } from "node:os";
import { join, parse } from "node:path";
import { app, BrowserWindow, dialog, ipcMain, Menu, safeStorage, session, shell, systemPreferences, utilityProcess } from "electron";

// Reels are stored under this address, so it must never change.
const PORT = 47031;
const HOME = `http://localhost:${PORT}`;
const SERVER = app.isPackaged ? join(process.resourcesPath, "server") : join(import.meta.dirname, "../build/desktop/server");

/** Services people may add an account for, and where each says whether a key is real. */
const KEYS = {
  elevenlabs: { env: "ELEVENLABS_API_KEY", check: "https://api.elevenlabs.io/v1/user", header: (key) => ({ "xi-api-key": key }) },
  openrouter: { env: "OPENROUTER_API_KEY", check: "https://openrouter.ai/api/v1/key", header: (key) => ({ Authorization: `Bearer ${key}` }) },
};
const keyFile = () => join(app.getPath("userData"), "keys.json");

/** Kept encrypted, with the secret in the macOS keychain. */
function readKeys() {
  let stored;
  try {
    stored = JSON.parse(readFileSync(keyFile(), "utf8"));
  } catch {
    return {};
  }
  const keys = {};
  for (const name of Object.keys(KEYS)) {
    try {
      if (stored[name]) keys[name] = safeStorage.decryptString(Buffer.from(stored[name], "base64"));
    } catch (e) {
      // The keychain said no, or belongs to another computer. The person can add the key again.
      console.error("key not readable", name, e);
    }
  }
  return keys;
}
function writeKeys(keys) {
  const sealed = Object.fromEntries(Object.entries(keys).map(([name, key]) => [name, safeStorage.encryptString(key).toString("base64")]));
  writeFileSync(keyFile(), JSON.stringify(sealed), { mode: 0o600 });
}

/** Apps opened from the Dock do not get the PATH of a terminal, which is where Claude Code and Codex are found. */
const findPath = () =>
  new Promise((resolve) => {
    const usual = [join(homedir(), ".local/bin"), "/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/bin", "/usr/sbin", "/sbin"].join(":");
    execFile(process.env.SHELL || "/bin/zsh", ["-ilc", 'printf "\\n<path>%s</path>" "$PATH"'], { timeout: 5000 }, (_, out) => {
      const found = /<path>(.*)<\/path>/.exec(String(out))?.[1];
      resolve(found ? `${found}:${usual}` : usual);
    }).stdin?.end();
  });

const isFree = () =>
  new Promise((resolve) => {
    const probe = createServer().once("error", () => resolve(false));
    probe.listen(PORT, "127.0.0.1", () => probe.close(() => resolve(true)));
  });

let path;
let keys = {};
let server = null;
let quitting = false;

async function startServer() {
  path ??= await findPath();
  for (let tries = 0; !(await isFree()); tries++) {
    if (tries === 20) throw new Error(`Another program is using port ${PORT}. Close it, or restart your Mac, and open ReelStudio again.`);
    await new Promise((r) => setTimeout(r, 100));
  }
  const env = { ...process.env, PATH: path, NODE_ENV: "production", HOSTNAME: "127.0.0.1", PORT: String(PORT), REELSTUDIO_LOCAL: "1" };
  for (const [name, { env: variable }] of Object.entries(KEYS)) env[variable] = keys[name] ?? "";
  const child = utilityProcess.fork(join(SERVER, "server.js"), [], { cwd: SERVER, env, stdio: "inherit", serviceName: "ReelStudio server" });
  server = child;
  let gone = false;
  child.once("exit", (code) => {
    gone = true;
    // It should only stop when told to. Bring it back, so the open reel keeps working.
    if (server === child && !quitting) {
      console.error("server stopped", code);
      server = null;
      startServer().catch(giveUp);
    }
  });
  for (let tries = 0; tries < 150; tries++) {
    if ((await fetch(`http://127.0.0.1:${PORT}/icon.svg`).catch(() => null))?.ok) return;
    if (gone) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  server = null;
  child.kill();
  throw new Error("ReelStudio could not start. Open it again, or download it again if that does not help.");
}
/** Keys are read when the server starts, so a new one needs a new server. */
async function restartServer() {
  const old = server;
  server = null;
  if (old) await new Promise((resolve) => (old.once("exit", resolve), old.kill()));
  await startServer();
}

function giveUp(error) {
  console.error(error);
  dialog.showErrorBox("ReelStudio", error.message);
  quitting = true;
  app.quit();
}

const isOurs = (url) => URL.canParse(url) && new URL(url).origin === HOME;
const fromPage = (event) => event.senderFrame?.parent === null && isOurs(event.senderFrame.url);

ipcMain.handle("keys", (event) => {
  if (!fromPage(event)) throw new Error("no");
  return Object.keys(keys);
});
/** Returns what is wrong, for the person, or an empty string. */
ipcMain.handle("save-key", async (event, name, value) => {
  if (!fromPage(event) || !Object.hasOwn(KEYS, name) || typeof value !== "string" || value.length > 500) throw new Error("no");
  const key = value.trim();
  if (key) {
    if (!/^[\x21-\x7e]+$/.test(key)) return "That is not a key. Copy it again.";
    const { check, header } = KEYS[name];
    const reply = await fetch(check, { headers: header(key), signal: AbortSignal.timeout(15_000) }).catch(() => null);
    if (!reply) return "We couldn’t check that key. Check your connection and try again.";
    // ElevenLabs also answers 401 for a good key that may not read the account.
    if (reply.status === 401 && !(await reply.text()).includes("missing_permissions")) return "That key was not accepted. Copy it again.";
  }
  const next = { ...keys };
  if (key) next[name] = key;
  else delete next[name];
  try {
    writeKeys(next);
  } catch (e) {
    console.error(e);
    return "macOS did not let us keep the key. Allow ReelStudio to use the keychain and try again.";
  }
  keys = next;
  await restartServer();
  return "";
});

let window = null;
function openWindow() {
  window = new BrowserWindow({
    width: 1440,
    height: 940,
    minWidth: 390,
    minHeight: 640,
    title: "ReelStudio",
    backgroundColor: "#ffffff",
    webPreferences: { preload: join(import.meta.dirname, "preload.cjs"), backgroundThrottling: false },
  });
  window.on("closed", () => (window = null));
  const { webContents } = window;
  // Everything that is not ReelStudio opens in the person's own browser.
  const outside = (url) => /^https:\/\//.test(url) && void shell.openExternal(url);
  webContents.setWindowOpenHandler(({ url }) => (outside(url), { action: "deny" }));
  webContents.on("will-navigate", (event) => {
    if (isOurs(event.url)) return;
    event.preventDefault();
    outside(event.url);
  });
  // A browser asks this by itself when a take or a finished file would be lost; an app has to.
  webContents.on("will-prevent-unload", (event) => {
    const leave = dialog.showMessageBoxSync(window, {
      type: "warning",
      buttons: ["Stay", "Leave"],
      defaultId: 0,
      cancelId: 0,
      message: "Leave now?",
      detail: "What you are recording or making right now will be lost.",
    });
    if (leave === 1) event.preventDefault();
    else quitting = false;
  });
  void window.loadURL(HOME);
}

/** Into Downloads and shown in the Finder, without asking and without replacing an earlier one. */
function saveDownloads() {
  session.defaultSession.on("will-download", (_, item) => {
    const folder = app.getPath("downloads");
    const { name, ext } = parse(item.getFilename());
    let file = join(folder, `${name}${ext}`);
    for (let n = 2; existsSync(file); n++) file = join(folder, `${name} ${n}${ext}`);
    item.setSavePath(file);
    item.once("done", (_, state) => {
      if (state === "completed") shell.showItemInFolder(file);
      else if (state === "interrupted") dialog.showErrorBox("ReelStudio", `The file could not be saved to ${folder}. Check that there is room on your Mac and try again.`);
    });
  });
}

const ALLOWED = new Set(["media", "clipboard-sanitized-write", "fullscreen", "screen-wake-lock", "persistent-storage"]);
function setPermissions() {
  session.defaultSession.setPermissionCheckHandler((_, permission, origin) => ALLOWED.has(permission) && isOurs(origin));
  session.defaultSession.setPermissionRequestHandler(async (_, permission, answer, details) => {
    if (!ALLOWED.has(permission) || !details.isMainFrame || !isOurs(details.requestingUrl)) return answer(false);
    let allowed = true;
    if (permission === "media") {
      for (const kind of details.mediaTypes ?? []) allowed = (await systemPreferences.askForMediaAccess(kind === "video" ? "camera" : "microphone")) && allowed;
    }
    answer(allowed);
  });
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => {
    if (window?.isMinimized()) window.restore();
    window?.focus();
  });
  app.on("window-all-closed", () => app.quit());
  app.on("before-quit", () => (quitting = true));
  app.on("quit", () => server?.kill());
  app
    .whenReady()
    .then(async () => {
      Menu.setApplicationMenu(
        Menu.buildFromTemplate([
          { role: "appMenu" },
          { role: "editMenu" },
          { label: "View", submenu: [{ role: "reload" }, { type: "separator" }, { role: "resetZoom" }, { role: "zoomIn" }, { role: "zoomOut" }, { type: "separator" }, { role: "togglefullscreen" }] },
          { role: "windowMenu" },
        ]),
      );
      setPermissions();
      saveDownloads();
      keys = readKeys();
      await startServer();
      openWindow();
    })
    .catch(giveUp);
}
