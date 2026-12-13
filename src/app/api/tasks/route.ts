import { db } from "@/db";
import { tasks as taskTable } from "@/db/schema";
import { MAX_TASKS, validateTaskDrafts } from "@/lib/tasks";
import { desc } from "drizzle-orm";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function GET() {
  try {
    const tasks = await db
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

    return Response.json({ tasks });
  } catch {
    return Response.json(
      { error: "Your tasks could not be loaded." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "Send a valid JSON request." },
      { status: 400 },
    );
  }

  if (!isRecord(body)) {
    return Response.json(
      { error: "Review your tasks and try again." },
      { status: 400 },
    );
  }

  let drafts;
  try {
    drafts = validateTaskDrafts(body.tasks);
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Review your tasks and try again.";
    return Response.json({ error: message }, { status: 400 });
  }

  if (drafts.length === 0) {
    return Response.json(
      { error: "Add at least one task before approving." },
      { status: 400 },
    );
  }
  if (drafts.length > MAX_TASKS) {
    return Response.json(
      { error: `You can approve up to ${MAX_TASKS} tasks at once.` },
      { status: 400 },
    );
  }

  try {
    const savedTasks = await db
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

    return Response.json({ tasks: savedTasks }, { status: 201 });
  } catch {
    return Response.json(
      { error: "Your approved tasks could not be saved." },
      { status: 500 },
    );
  }
}
