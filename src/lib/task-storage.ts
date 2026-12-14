import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { desc, eq } from "drizzle-orm";
import { tasks as taskTable } from "@/db/schema";
import type { TaskDraft, TaskStatus } from "@/lib/tasks";

type StoredTask = {
  id: string;
  title: string;
  dueDate: string | null;
  status: TaskStatus;
  createdAt: string;
  updatedAt: string;
};

export type TaskRecord = {
  id: string;
  title: string;
  dueDate: string | null;
  status: TaskStatus;
  createdAt: string | Date;
};

const localStorePath = path.join(process.cwd(), ".local-data", "tasks.json");
const globalForTaskStore = globalThis as typeof globalThis & {
  __littlelistTaskStoreQueue?: Promise<void>;
};

function isLocalDevelopment(): boolean {
  return process.env.NODE_ENV !== "production";
}

async function withLocalStore<T>(operation: () => Promise<T>): Promise<T> {
  const previous = globalForTaskStore.__littlelistTaskStoreQueue ?? Promise.resolve();
  let release!: () => void;
  globalForTaskStore.__littlelistTaskStoreQueue = new Promise<void>((resolve) => {
    release = resolve;
  });

  await previous;
  try {
    return await operation();
  } finally {
    release();
  }
}

function isStoredTask(value: unknown): value is StoredTask {
  if (typeof value !== "object" || value === null) return false;
  return (
    "id" in value &&
    typeof value.id === "string" &&
    "title" in value &&
    typeof value.title === "string" &&
    "dueDate" in value &&
    (value.dueDate === null || typeof value.dueDate === "string") &&
    "status" in value &&
    (value.status === "open" || value.status === "done") &&
    "createdAt" in value &&
    typeof value.createdAt === "string" &&
    "updatedAt" in value &&
    typeof value.updatedAt === "string"
  );
}

function toTaskRecord(task: StoredTask): TaskRecord {
  return {
    id: task.id,
    title: task.title,
    dueDate: task.dueDate,
    status: task.status,
    createdAt: task.createdAt,
  };
}

async function readLocalTasks(): Promise<StoredTask[]> {
  let contents: string;
  try {
    contents = await readFile(localStorePath, "utf8");
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "ENOENT"
    ) {
      return [];
    }
    throw error;
  }

  const parsed: unknown = JSON.parse(contents);
  if (!Array.isArray(parsed) || !parsed.every(isStoredTask)) {
    throw new Error("The local task store contains invalid data.");
  }
  return parsed;
}

async function writeLocalTasks(tasks: StoredTask[]): Promise<void> {
  await mkdir(path.dirname(localStorePath), { recursive: true });
  const tempPath = `${localStorePath}.${randomUUID()}.tmp`;
  try {
    await writeFile(tempPath, JSON.stringify(tasks, null, 2), {
      encoding: "utf8",
      flag: "wx",
    });
    await rename(tempPath, localStorePath);
  } catch (error) {
    await rm(tempPath, { force: true });
    throw error;
  }
}

async function getDatabase() {
  const { db } = await import("@/db");
  return db;
}

export async function listTasks(): Promise<TaskRecord[]> {
  if (isLocalDevelopment()) {
    return withLocalStore(async () =>
      (await readLocalTasks())
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 100)
        .map(toTaskRecord),
    );
  }

  const db = await getDatabase();
  return db
    .select({
      id: taskTable.id,
      title: taskTable.title,
      dueDate: taskTable.dueDate,
      status: taskTable.status,
      createdAt: taskTable.createdAt,
    })
    .from(taskTable)
    .orderBy(desc(taskTable.createdAt))
    .limit(100);
}

export async function createTasks(drafts: TaskDraft[]): Promise<TaskRecord[]> {
  if (isLocalDevelopment()) {
    return withLocalStore(async () => {
      const tasks = await readLocalTasks();
      const now = new Date().toISOString();
      const created = drafts.map((draft) => ({
        ...draft,
        id: randomUUID(),
        createdAt: now,
        updatedAt: now,
      }));
      await writeLocalTasks([...created, ...tasks]);
      return created.map(toTaskRecord);
    });
  }

  const db = await getDatabase();
  return db
    .insert(taskTable)
    .values(
      drafts.map(({ title, dueDate }) => ({
        title,
        dueDate,
        status: "open" as const,
      })),
    )
    .returning({
      id: taskTable.id,
      title: taskTable.title,
      dueDate: taskTable.dueDate,
      status: taskTable.status,
      createdAt: taskTable.createdAt,
    });
}

export async function updateTask(
  id: string,
  status: TaskStatus,
): Promise<TaskRecord | null> {
  if (isLocalDevelopment()) {
    return withLocalStore(async () => {
      const tasks = await readLocalTasks();
      const task = tasks.find((item) => item.id === id);
      if (!task) return null;
      const updated = { ...task, status, updatedAt: new Date().toISOString() };
      await writeLocalTasks(
        tasks.map((item) => (item.id === id ? updated : item)),
      );
      return toTaskRecord(updated);
    });
  }

  const db = await getDatabase();
  const [task] = await db
    .update(taskTable)
    .set({ status, updatedAt: new Date() })
    .where(eq(taskTable.id, id))
    .returning({
      id: taskTable.id,
      title: taskTable.title,
      dueDate: taskTable.dueDate,
      status: taskTable.status,
      createdAt: taskTable.createdAt,
    });
  return task ?? null;
}

export async function deleteTask(id: string): Promise<boolean> {
  if (isLocalDevelopment()) {
    return withLocalStore(async () => {
      const tasks = await readLocalTasks();
      if (!tasks.some((task) => task.id === id)) return false;
      await writeLocalTasks(tasks.filter((task) => task.id !== id));
      return true;
    });
  }

  const db = await getDatabase();
  const [deleted] = await db
    .delete(taskTable)
    .where(eq(taskTable.id, id))
    .returning({ id: taskTable.id });
  return Boolean(deleted);
}
