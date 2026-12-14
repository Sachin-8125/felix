import { deleteTask, updateTask } from "@/lib/task-storage";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const { id } = await context.params;
  if (!uuidPattern.test(id)) {
    return Response.json(
      { error: "That task could not be found." },
      { status: 404 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "Send a valid JSON request." },
      { status: 400 },
    );
  }

  if (
    typeof body !== "object" ||
    body === null ||
    !("status" in body) ||
    (body.status !== "open" && body.status !== "done")
  ) {
    return Response.json(
      { error: "Choose a valid task status." },
      { status: 400 },
    );
  }

  try {
    const task = await updateTask(id, body.status);

    if (!task)
      return Response.json(
        { error: "That task could not be found." },
        { status: 404 },
      );
    return Response.json({ task });
  } catch (error) {
    console.error("Failed to update task:", error);
    return Response.json(
      { error: "That task could not be updated." },
      { status: 500 },
    );
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const { id } = await context.params;
  if (!uuidPattern.test(id)) {
    return Response.json(
      { error: "That task could not be found." },
      { status: 404 },
    );
  }

  try {
    if (!(await deleteTask(id)))
      return Response.json(
        { error: "That task could not be found." },
        { status: 404 },
      );
    return Response.json({ success: true });
  } catch (error) {
    console.error("Failed to remove task:", error);
    return Response.json(
      { error: "That task could not be removed." },
      { status: 500 },
    );
  }
}