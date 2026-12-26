/** All the page may ask of the app. A saved key can be replaced or removed, never read back. */
// A sandboxed preload cannot be a module.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("desktop", {
  keys: () => ipcRenderer.invoke("keys"),
  saveKey: (name, value) => ipcRenderer.invoke("save-key", name, value),
});
