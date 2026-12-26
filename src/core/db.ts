import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { Clip, Project } from "./types";

interface Schema extends DBSchema {
  projects: { key: string; value: Project };
  clips: { key: string; value: Clip; indexes: { project: string } };
}

let connection: Promise<IDBPDatabase<Schema>> | null = null;

function db(): Promise<IDBPDatabase<Schema>> {
  connection ??= openDB<Schema>("reelstudio", 1, {
    upgrade(d) {
      d.createObjectStore("projects", { keyPath: "id" });
      d.createObjectStore("clips", { keyPath: "id" }).createIndex("project", "projectId");
    },
    terminated() {
      connection = null;
    },
  }).catch((e: unknown) => {
    connection = null;
    throw e;
  });
  return connection;
}

export async function listProjects(): Promise<Project[]> {
  const all = await (await db()).getAll("projects");
  return all.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveProject(project: Project): Promise<void> {
  await (await db()).put("projects", project);
}

export async function saveClip(clip: Clip): Promise<void> {
  await (await db()).put("clips", clip);
}

export async function loadClips(projectId: string): Promise<Clip[]> {
  return (await db()).getAllFromIndex("clips", "project", projectId);
}

export async function deleteClips(ids: string[]): Promise<void> {
  const tx = (await db()).transaction("clips", "readwrite");
  await Promise.all([...ids.map((id) => tx.store.delete(id)), tx.done]);
}

export async function deleteProject(id: string): Promise<void> {
  const tx = (await db()).transaction(["projects", "clips"], "readwrite");
  const keys = await tx.objectStore("clips").index("project").getAllKeys(id);
  await Promise.all([
    ...keys.map((k) => tx.objectStore("clips").delete(k)),
    tx.objectStore("projects").delete(id),
    tx.done,
  ]);
}
