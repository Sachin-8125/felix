import { MAX_TASKS, validateTaskDrafts } from "@/lib/tasks";
import { createTasks, listTasks } from "@/lib/task-storage";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function GET() {
  try {
    return Response.json({ tasks: await listTasks() });
  } catch (error) {
    console.error("Failed to load tasks:", error);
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
    const savedTasks = await createTasks(drafts);
    return Response.json({ tasks: savedTasks }, { status: 201 });
  } catch (error) {
    console.error("Failed to save approved tasks:", error);
    return Response.json(
      { error: "Your approved tasks could not be saved." },
      { status: 500 },
    );
  }
}
