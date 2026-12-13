export const MAX_TASKS = 20;
export const MAX_TASK_TITLE_LENGTH = 200;
export const MAX_PROMPT_LENGTH = 1_000;

export type TaskStatus = "open" | "done";

export type TaskDraft = {
  title: string;
  dueDate: string | null;
  status: "open";
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isValidIsoDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function validateTaskDrafts(value: unknown): TaskDraft[] {
  if (!Array.isArray(value) || value.length > MAX_TASKS) {
    throw new Error(`A draft must contain no more than ${MAX_TASKS} tasks.`);
  }

  return value.map((candidate, index) => {
    if (!isRecord(candidate)) {
      throw new Error(`Task ${index + 1} is not a valid task.`);
    }

    const title =
      typeof candidate.title === "string" ? candidate.title.trim() : "";
    if (!title || title.length > MAX_TASK_TITLE_LENGTH) {
      throw new Error(
        `Task ${index + 1} needs a title under ${MAX_TASK_TITLE_LENGTH} characters.`,
      );
    }

    const dueDate = candidate.dueDate;
    if (
      dueDate !== null &&
      (typeof dueDate !== "string" || !isValidIsoDate(dueDate))
    ) {
      throw new Error(`Task ${index + 1} has an invalid due date.`);
    }

    if (candidate.status !== "open") {
      throw new Error(`Task ${index + 1} must start with open status.`);
    }

    return { title, dueDate, status: "open" };
  });
}

type DateMatch = {
  value: string;
  index: number;
  end: number;
};

const monthNumbers: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

const weekdayNumbers: Record<string, number> = {
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
};

function localIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function dateFromParts(year: number, month: number, day: number): Date | null {
  const date = new Date(year, month, day, 12);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

function findDatePhrase(text: string, now: Date): DateMatch | null {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);

  const isoMatch = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(text);
  if (isoMatch && isValidIsoDate(isoMatch[0])) {
    return {
      value: isoMatch[0],
      index: isoMatch.index,
      end: isoMatch.index + isoMatch[0].length,
    };
  }

  const monthNames = Object.keys(monthNumbers).join("|");
  const monthFirst = new RegExp(
    `\\b(${monthNames})\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?\\b`,
    "i",
  ).exec(text);
  const dayFirst = new RegExp(
    `\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${monthNames})(?:\\s+(\\d{4}))?\\b`,
    "i",
  ).exec(text);
  const namedDate = monthFirst ?? dayFirst;

  if (namedDate) {
    const monthName = monthFirst ? namedDate[1] : namedDate[2];
    const day = Number(monthFirst ? namedDate[2] : namedDate[1]);
    const requestedYear = Number(monthFirst ? namedDate[3] : namedDate[3]);
    const month = monthNumbers[monthName.toLowerCase()];
    let year = requestedYear || today.getFullYear();
    let date = dateFromParts(year, month, day);

    if (!date) return null;
    if (!requestedYear && date < today) {
      year += 1;
      date = dateFromParts(year, month, day);
    }

    if (date) {
      return {
        value: localIsoDate(date),
        index: namedDate.index,
        end: namedDate.index + namedDate[0].length,
      };
    }
  }

  const relativePatterns: Array<{
    pattern: RegExp;
    days: number | ((match: RegExpExecArray) => number);
  }> = [
    { pattern: /\bday after tomorrow\b/i, days: 2 },
    { pattern: /\btomorrow\b/i, days: 1 },
    { pattern: /\btoday\b/i, days: 0 },
    {
      pattern: /\bin\s+(\d{1,2})\s+days?\b/i,
      days: (match) => Number(match[1]),
    },
  ];

  for (const item of relativePatterns) {
    const match = item.pattern.exec(text);
    if (!match) continue;
    const offset = typeof item.days === "number" ? item.days : item.days(match);
    const date = new Date(today);
    date.setDate(date.getDate() + offset);
    return {
      value: localIsoDate(date),
      index: match.index,
      end: match.index + match[0].length,
    };
  }

  const weekdayNames = Object.keys(weekdayNumbers).join("|");
  const weekdayMatch = new RegExp(
    `\\b(?:(next|this)\\s+)?(${weekdayNames})\\b`,
    "i",
  ).exec(text);

  if (weekdayMatch) {
    const qualifier = weekdayMatch[1]?.toLowerCase();
    const weekday = weekdayNumbers[weekdayMatch[2].toLowerCase()];
    let offset = (weekday - today.getDay() + 7) % 7;
    if (qualifier === "next" && offset === 0) offset = 7;

    const date = new Date(today);
    date.setDate(date.getDate() + offset);
    return {
      value: localIsoDate(date),
      index: weekdayMatch.index,
      end: weekdayMatch.index + weekdayMatch[0].length,
    };
  }

  return null;
}

const actionWords =
  "check|call|buy|get|grab|pick\\s+up|invite|text|message|email|send|book|schedule|plan|prepare|make|bring|pack|order|pay|review|finish|write|clean|water|feed|take|drop|submit|renew|find|look|research|confirm|cancel|visit|meet|ask|update|create|return|compare|go|walk|run|do|start|set|charge|print|share|coordinate|arrange|shop|wash|cook|bake|read|work|organize|move|practice|test|refill|replace|save|download|upload|register|collect|pick|remind|pay|reserve|deliver|file|sort|measure|install|open|close|turn|change|book|post|reply|follow|prepare|review|sign|wrap|pack|gather|call|grab|bring|make|schedule|draft|complete|finish|confirm|check";

function splitActionList(text: string): string[] {
  const actionSplit = new RegExp(
    `\\s+and\\s+(?=(?:to\\s+)?(?:${actionWords})\\b)`,
    "i",
  );
  return text
    .split(/[,;\n]+/)
    .flatMap((part) => part.split(/\s+(?:and then|then)\s+/i))
    .flatMap((part) => part.split(actionSplit))
    .map((part) => part.trim())
    .filter(Boolean);
}

function cleanTaskTitle(
  text: string,
  now: Date,
): { title: string; dueDate: string | null } | null {
  let title = text
    .replace(/^[\s•\-*]+/, "")
    .replace(/^(?:and|then|also|to|please)\s+/i, "")
    .trim();

  const datePhrase = findDatePhrase(title, now);
  let dueDate: string | null = null;

  if (datePhrase) {
    dueDate = datePhrase.value;
    let start = datePhrase.index;
    const leadingPreposition = title
      .slice(0, start)
      .match(/\b(?:by|on|for|before|this coming)\s*$/i);
    if (leadingPreposition) start -= leadingPreposition[0].length;
    title = `${title.slice(0, start)} ${title.slice(datePhrase.end)}`;
  }

  title = title
    .replace(/\b(?:due|by|on|for)\s*$/i, "")
    .replace(/\s+/g, " ")
    .replace(/^[\s,.;:]+|[\s,.;:!?]+$/g, "")
    .trim();

  if (!title) return null;
  if (title.length > MAX_TASK_TITLE_LENGTH) {
    title = `${title.slice(0, MAX_TASK_TITLE_LENGTH - 1).trimEnd()}…`;
  }

  title = title[0].toLocaleUpperCase() + title.slice(1);
  return { title, dueDate };
}

export function extractTaskDraftsFromText(
  prompt: string,
  now = new Date(),
): TaskDraft[] {
  let taskText = prompt.trim();
  const colon = taskText.indexOf(":");

  if (colon >= 0 && taskText.slice(colon + 1).trim()) {
    taskText = taskText.slice(colon + 1).trim();
  } else {
    taskText = taskText.replace(
      /^(?:please\s+)?(?:remind me to|remind me|remember to|don't forget to|do not forget to|i need to|i have to|help me to|help me|could you|can you)\s+/i,
      "",
    );
  }

  const tasks = splitActionList(taskText)
    .map((part) => cleanTaskTitle(part, now))
    .filter(
      (task): task is { title: string; dueDate: string | null } =>
        task !== null,
    )
    .slice(0, MAX_TASKS)
    .map((task) => ({ ...task, status: "open" as const }));

  return tasks;
}