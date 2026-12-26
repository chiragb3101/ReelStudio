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

/**
 * Store a reel together with footage it has gained, and drop footage it no longer uses.
 * One transaction: if anything fails, what was stored before is untouched.
 */
export async function saveReel(project: Project, added: readonly Clip[]): Promise<void> {
  const tx = (await db()).transaction(["projects", "clips"], "readwrite");
  const clips = tx.objectStore("clips");
  const used = new Set(project.shots.map((s) => s.clipId));
  const write = async () => {
    for (const clip of added) await clips.put(clip);
    await tx.objectStore("projects").put(project);
    for (const key of await clips.index("project").getAllKeys(project.id)) {
      if (!used.has(key)) await clips.delete(key);
    }
  };
  try {
    await write();
  } catch (e) {
    try {
      tx.abort();
    } catch {
      // The failure already aborted it.
    }
    await tx.done.catch(() => undefined);
    throw e;
  }
  // A full disk can surface only here, when the transaction commits.
  await tx.done;
}

export async function loadClips(projectId: string): Promise<Clip[]> {
  return (await db()).getAllFromIndex("clips", "project", projectId);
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
