import {
  extractTaskDraftsFromText,
  MAX_PROMPT_LENGTH,
  validateTaskDrafts,
} from "@/lib/tasks";

const taskJsonSchema = {
  type: "object",
  properties: {
    tasks: {
      type: "array",
      maxItems: 20,
      items: {
        type: "object",
        properties: {
          title: {
            type: "string",
            description: "A concise, action-oriented task title.",
          },
          dueDate: {
            type: ["string", "null"],
            format: "date",
            description:
              "An explicitly stated due date in YYYY-MM-DD form, or null.",
          },
          status: {
            type: "string",
            enum: ["open"],
          },
        },
        required: ["title", "dueDate", "status"],
        additionalProperties: false,
      },
    },
  },
  required: ["tasks"],
  additionalProperties: false,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readOutputText(result: Record<string, unknown>): string | null {
  if (typeof result.output_text === "string") return result.output_text;
  if (!Array.isArray(result.output)) return null;

  for (const item of result.output) {
    if (
      !isRecord(item) ||
      item.type !== "message" ||
      !Array.isArray(item.content)
    )
      continue;
    for (const part of item.content) {
      if (
        isRecord(part) &&
        part.type === "output_text" &&
        typeof part.text === "string"
      ) {
        return part.text;
      }
    }
  }

  return null;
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

  if (!isRecord(body) || typeof body.prompt !== "string") {
    return Response.json(
      { error: "Add a plain-language request to draft." },
      { status: 400 },
    );
  }

  const prompt = body.prompt.trim();
  if (!prompt) {
    return Response.json(
      { error: "Write a request before drafting tasks." },
      { status: 400 },
    );
  }
  if (prompt.length > MAX_PROMPT_LENGTH) {
    return Response.json(
      { error: `Keep your request under ${MAX_PROMPT_LENGTH} characters.` },
      { status: 400 },
    );
  }

  const localTasks = extractTaskDraftsFromText(prompt);
  const apiKey = process.env.OPENAI_API_KEY;

  if (!apiKey) {
    return Response.json({ tasks: localTasks, source: "local", notice: null });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);

  try {
    const today = new Date().toISOString().slice(0, 10);
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      cache: "no-store",
      signal: controller.signal,
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-4o-mini",
        input: [
          {
            role: "system",
            content: `Turn the user's request into concrete tasks, using only actions they actually asked for. Return an empty tasks array if there are no clear actions. Keep titles concise and preserve names and details. Every task starts with status open. Do not create reminders, perform actions, or save anything. Only set a due date when the user clearly states a due date for that specific task. A date that describes an event is context, not a deadline for every preparation step. Never guess a date or deadline. Resolve explicit relative dates using today's date, ${today}, and return dates as YYYY-MM-DD.`,
          },
          { role: "user", content: prompt },
        ],
        text: {
          format: {
            type: "json_schema",
            name: "task_draft",
            strict: true,
            schema: taskJsonSchema,
          },
        },
        max_output_tokens: 1_200,
      }),
    });

    if (!response.ok)
      throw new Error("The task model request did not succeed.");
    const result: unknown = await response.json();
    if (!isRecord(result) || result.status !== "completed") {
      throw new Error("The task model returned an incomplete response.");
    }

    const outputText = readOutputText(result);
    if (!outputText)
      throw new Error("The task model returned no structured tasks.");

    const parsed: unknown = JSON.parse(outputText);
    if (!isRecord(parsed))
      throw new Error("The task model returned invalid task data.");
    const tasks = validateTaskDrafts(parsed.tasks);

    return Response.json({ tasks, source: "openai", notice: null });
  } catch {
    return Response.json({
      tasks: localTasks,
      source: "local",
      notice:
        "AI is unavailable right now, so a quick local draft is ready instead.",
    });
  } finally {
    clearTimeout(timeout);
  }
}
