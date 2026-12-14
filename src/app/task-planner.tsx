"use client";

import { useState } from "react";
import Link from "next/link";
import type { TaskDraft, TaskStatus } from "@/lib/tasks";

type SavedTask = {
  id: string;
  title: string;
  dueDate: string | null;
  status: TaskStatus;
};

type DraftRow = TaskDraft & { key: string };
type TaskPlannerProps = {
  initialTasks: SavedTask[];
  initialLoadError?: string | null;
};
type IconName = "sparkle" | "arrow" | "check" | "plus" | "trash" | "calendar" | "lock" | "inbox";

const examplePrompts = [
  {
    label: "Picnic plans",
    value: "Plan a picnic Saturday: check the weather, get snacks, invite Lee",
  },
  {
    label: "A couple errands",
    value: "Remind me to pick up a parcel tomorrow and buy coffee",
  },
  {
    label: "A thoughtful catch-up",
    value: "This week: call Maya, send the photos, and find a time for lunch",
  },
];

function Icon({ name, className = "" }: { name: IconName; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {name === "sparkle" && (
        <>
          <path d="m12 3 1.7 5.3L19 10l-5.3 1.7L12 17l-1.7-5.3L5 10l5.3-1.7L12 3Z" />
          <path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z" />
        </>
      )}
      {name === "arrow" && <path d="M5 12h14M13 5l7 7-7 7" />}
      {name === "check" && <path d="m5 12 4 4L19 6" />}
      {name === "plus" && <path d="M12 5v14M5 12h14" />}
      {name === "trash" && (
        <>
          <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
        </>
      )}
      {name === "calendar" && (
        <>
          <rect x="4" y="5" width="16" height="15" rx="2" />
          <path d="M8 3v4M16 3v4M4 10h16" />
        </>
      )}
      {name === "lock" && (
        <>
          <rect x="5" y="10" width="14" height="11" rx="2" />
          <path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" />
        </>
      )}
      {name === "inbox" && (
        <>
          <path d="M4 5h16l2 10v4H2v-4L4 5Z" />
          <path d="M2 14h5l2 3h6l2-3h5" />
        </>
      )}
    </svg>
  );
}

function makeDraftKey(index: number): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `draft-${Date.now()}-${index}`;
}

function formatDueDate(value: string): string {
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en", {
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(date);
}

function errorMessage(data: unknown, fallback: string): string {
  if (
    typeof data === "object" &&
    data !== null &&
    "error" in data &&
    typeof data.error === "string"
  ) {
    return data.error;
  }
  return fallback;
}

export default function TaskPlanner({
  initialTasks,
  initialLoadError = null,
}: TaskPlannerProps) {
  const [tasks, setTasks] = useState<SavedTask[]>(initialTasks);
  const [prompt, setPrompt] = useState("");
  const [draft, setDraft] = useState<DraftRow[] | null>(null);
  const [draftSource, setDraftSource] = useState<"openai" | "local" | null>(null);
  const [draftNotice, setDraftNotice] = useState<string | null>(null);
  const [view, setView] = useState<"tasks" | "draft">("tasks");
  const [statusFilter, setStatusFilter] = useState<"open" | "done">("open");
  const [isDrafting, setIsDrafting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [busyTaskIds, setBusyTaskIds] = useState<string[]>([]);
  const [composerError, setComposerError] = useState<string | null>(null);
  const [draftError, setDraftError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const openCount = tasks.filter((task) => task.status === "open").length;
  const doneCount = tasks.length - openCount;
  const visibleTasks = tasks.filter((task) => task.status === statusFilter);

  async function createDraft() {
    if (!prompt.trim()) {
      setComposerError("Write a thought first, and I’ll turn it into a draft.");
      return;
    }

    setComposerError(null);
    setDraftError(null);
    setActionError(null);
    setSuccess(null);
    setIsDrafting(true);

    try {
      const response = await fetch("/api/tasks/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt }),
      });
      const data = (await response.json()) as {
        tasks?: TaskDraft[];
        source?: "openai" | "local";
        notice?: string | null;
        error?: string;
      };

      if (!response.ok) throw new Error(errorMessage(data, "Your draft could not be created."));
      if (!Array.isArray(data.tasks)) throw new Error("The draft was not in the expected format.");

      setDraft(data.tasks.map((task, index) => ({ ...task, key: makeDraftKey(index) })));
      setDraftSource(data.source === "openai" ? "openai" : "local");
      setDraftNotice(data.notice ?? null);
      setView("draft");
      setStatusFilter("open");
    } catch (error) {
      setComposerError(error instanceof Error ? error.message : "Your draft could not be created.");
    } finally {
      setIsDrafting(false);
    }
  }

  async function approveDraft() {
    if (!draft?.length) return;
    if (draft.some((task) => !task.title.trim())) {
      setDraftError("Give every step a title before approving.");
      return;
    }

    setDraftError(null);
    setActionError(null);
    setIsSaving(true);

    try {
      const response = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tasks: draft.map(({ title, dueDate }) => ({
            title: title.trim(),
            dueDate,
            status: "open",
          })),
        }),
      });
      const data = (await response.json()) as { tasks?: SavedTask[]; error?: string };
      if (!response.ok) throw new Error(errorMessage(data, "Your tasks could not be saved."));
      if (!Array.isArray(data.tasks)) throw new Error("The approved tasks could not be loaded.");

      setTasks((current) => [...data.tasks!, ...current]);
      setDraft(null);
      setDraftSource(null);
      setDraftNotice(null);
      setView("tasks");
      setStatusFilter("open");
      setSuccess(`${data.tasks.length} task${data.tasks.length === 1 ? "" : "s"} added to your open list.`);
    } catch (error) {
      setDraftError(error instanceof Error ? error.message : "Your tasks could not be saved.");
    } finally {
      setIsSaving(false);
    }
  }

  async function changeTaskStatus(task: SavedTask) {
    const status: TaskStatus = task.status === "open" ? "done" : "open";
    setActionError(null);
    setBusyTaskIds((current) => [...current, task.id]);

    try {
      const response = await fetch(`/api/tasks/${task.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = (await response.json()) as { task?: SavedTask; error?: string };
      if (!response.ok || !data.task) {
        throw new Error(errorMessage(data, "That task could not be updated."));
      }
      setTasks((current) => current.map((item) => (item.id === task.id ? data.task! : item)));
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "That task could not be updated.");
    } finally {
      setBusyTaskIds((current) => current.filter((id) => id !== task.id));
    }
  }

  async function removeTask(task: SavedTask) {
    if (!window.confirm(`Remove “${task.title}” from your list?`)) return;
    setActionError(null);
    setBusyTaskIds((current) => [...current, task.id]);

    try {
      const response = await fetch(`/api/tasks/${task.id}`, { method: "DELETE" });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(errorMessage(data, "That task could not be removed."));
      setTasks((current) => current.filter((item) => item.id !== task.id));
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "That task could not be removed.");
    } finally {
      setBusyTaskIds((current) => current.filter((id) => id !== task.id));
    }
  }

  function updateDraft(key: string, field: "title" | "dueDate", value: string) {
    setDraft((current) =>
      current?.map((task) =>
        task.key === key
          ? { ...task, [field]: field === "dueDate" ? value || null : value }
          : task,
      ) ?? null,
    );
    setDraftError(null);
  }

  function addDraftTask() {
    setDraft((current) => [
      ...(current ?? []),
      { key: makeDraftKey(current?.length ?? 0), title: "", dueDate: null, status: "open" },
    ]);
  }

  function removeDraftTask(key: string) {
    setDraft((current) => current?.filter((task) => task.key !== key) ?? null);
    setDraftError(null);
  }

  const isDraftView = view === "draft" && draft !== null;

  return (
    <div className="app-shell">
      <header className="topbar">
        <Link className="brand" href="/" aria-label="Littlelist home">
          <span className="brand-mark"><Icon name="sparkle" /></span>
          <span className="brand-name">felix<span>.</span></span>
        </Link>
        <div className="topbar-right">
          <span className="privacy-chip"><Icon name="lock" />Private by design</span>
          <span className="mode-chip"><span className="mode-dot" />Draft mode</span>
        </div>
      </header>

      <main className="main-wrap">
        <section className="intro-section">
          <div className="intro-copy">
            <div className="eyebrow"><span className="eyebrow-dot" />A LITTLE SPACE FOR YOUR TO-DOS</div>
            <h1>Get it out of your head.<br /><em>Get on with your day.</em></h1>
            <p>Drop in a thought. Get a clear, editable plan back.</p>
          </div>
          <div className="intro-note" aria-hidden="true">
            <span className="intro-note-mark"><Icon name="sparkle" /></span>
            <span>Small steps.<br />A little more breathing room.</span>
          </div>
        </section>

        <div className="workspace-grid">
          <section className="compose-card" aria-labelledby="compose-title">
            <div className="card-topline">
              <span className="step-label"><span>01</span> START WITH A THOUGHT</span>
              <span className="ai-chip"><Icon name="sparkle" />Task helper</span>
            </div>

            <div className="compose-heading">
              <h2 id="compose-title">What’s on your mind?</h2>
              <p>Say it plainly. I’ll find the next steps.</p>
            </div>

            <div className="prompt-field">
              <textarea
                id="task-request"
                aria-label="Describe what you need to do"
                maxLength={1_000}
                placeholder="Plan a picnic Saturday: check the weather, get snacks, invite Lee"
                value={prompt}
                onChange={(event) => {
                  setPrompt(event.target.value);
                  setComposerError(null);
                }}
                onKeyDown={(event) => {
                  if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
                    event.preventDefault();
                    void createDraft();
                  }
                }}
              />
              <div className="field-foot">
                <span>Write it how you’d say it</span>
                <span>{prompt.length.toLocaleString()} / 1,000</span>
              </div>
            </div>

            <div className="example-block">
              <span className="tiny-label">NEED A STARTING POINT?</span>
              <div className="example-list">
                {examplePrompts.map((example) => (
                  <button
                    className="example-chip"
                    key={example.label}
                    onClick={() => {
                      setPrompt(example.value);
                      setComposerError(null);
                    }}
                    type="button"
                  >
                    {example.label}
                  </button>
                ))}
              </div>
            </div>

            {composerError && <p className="inline-alert" role="alert">{composerError}</p>}

            <button className="primary-button" type="button" onClick={() => void createDraft()} disabled={isDrafting}>
              <span>{isDrafting ? "Finding the steps…" : "Draft my tasks"}</span>
              <span className="button-icon"><Icon name={isDrafting ? "sparkle" : "arrow"} /></span>
            </button>

            <div className="approval-note">
              <span className="approval-icon"><Icon name="lock" /></span>
              <span><strong>Just a draft.</strong> No reminders, no surprise saves.</span>
            </div>
          </section>

          <section className="task-card" aria-labelledby="list-title">
            <div className="task-card-head">
              <div>
                <div className="section-kicker">{isDraftView ? "STEP 02  ·  REVIEW" : "YOUR SPACE"}</div>
                <h2 id="list-title">{isDraftView ? "Take a look." : "Your little list."}</h2>
              </div>
              <div className="task-total" aria-label={`${openCount} open tasks`}>
                <span>{openCount}</span><small>OPEN</small>
              </div>
            </div>

            {success && !isDraftView && <div className="success-banner" role="status"><Icon name="check" />{success}</div>}
            {initialLoadError && !isDraftView && (
              <p className="inline-alert list-alert" role="alert">{initialLoadError}</p>
            )}

            <div className="task-tabs" role="tablist" aria-label="Task views">
              {draft !== null && (
                <button
                  aria-selected={view === "draft"}
                  className={`task-tab ${view === "draft" ? "is-active" : ""}`}
                  onClick={() => setView("draft")}
                  role="tab"
                  type="button"
                >
                  Draft preview <span>{draft.length}</span>
                </button>
              )}
              <button
                aria-selected={view === "tasks" && statusFilter === "open"}
                className={`task-tab ${view === "tasks" && statusFilter === "open" ? "is-active" : ""}`}
                onClick={() => { setView("tasks"); setStatusFilter("open"); }}
                role="tab"
                type="button"
              >
                Open <span>{openCount}</span>
              </button>
              <button
                aria-selected={view === "tasks" && statusFilter === "done"}
                className={`task-tab ${view === "tasks" && statusFilter === "done" ? "is-active" : ""}`}
                onClick={() => { setView("tasks"); setStatusFilter("done"); }}
                role="tab"
                type="button"
              >
                Done <span>{doneCount}</span>
              </button>
            </div>

            {isDraftView ? (
              <div className="draft-view" role="tabpanel">
                <div className="draft-summary">
                  <span className="draft-summary-icon"><Icon name="sparkle" /></span>
                  <div>
                    <strong>{draftSource === "openai" ? "A thoughtful first pass" : "A quick first pass"}</strong>
                    <span>{draftSource === "openai" ? "AI-assisted · review every detail" : "Local draft · review every detail"}</span>
                  </div>
                  <span className="not-saved-label">NOT SAVED</span>
                </div>

                {draftNotice && <p className="notice-line" role="status">{draftNotice}</p>}

                {draft.length === 0 ? (
                  <div className="draft-empty">
                    <span className="draft-empty-icon"><Icon name="inbox" /></span>
                    <strong>No clear steps found just yet.</strong>
                    <span>Try phrasing your thought as an action you’d like to take.</span>
                    <button className="text-button" type="button" onClick={() => { setView("tasks"); setComposerError(null); }}>
                      Edit your request <Icon name="arrow" />
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="draft-list">
                      {draft.map((task, index) => (
                        <article className="draft-row" key={task.key}>
                          <span className="draft-number">{String(index + 1).padStart(2, "0")}</span>
                          <div className="draft-fields">
                            <label className="visually-hidden" htmlFor={`draft-title-${task.key}`}>Task title</label>
                            <input
                              id={`draft-title-${task.key}`}
                              className="draft-title-input"
                              maxLength={200}
                              onChange={(event) => updateDraft(task.key, "title", event.target.value)}
                              placeholder="Name this step"
                              value={task.title}
                            />
                            <div className="draft-date-row">
                              <Icon name="calendar" />
                              <span>Due date</span>
                              <label className="visually-hidden" htmlFor={`draft-date-${task.key}`}>Due date for {task.title || `task ${index + 1}`}</label>
                              <input
                                id={`draft-date-${task.key}`}
                                aria-label={`Due date for ${task.title || `task ${index + 1}`}`}
                                className="draft-date-input"
                                onChange={(event) => updateDraft(task.key, "dueDate", event.target.value)}
                                type="date"
                                value={task.dueDate ?? ""}
                              />
                              {!task.dueDate && <span className="no-date-hint">No date set</span>}
                            </div>
                          </div>
                          <button
                            aria-label={`Remove ${task.title || `task ${index + 1}`} from draft`}
                            className="icon-button remove-draft-button"
                            onClick={() => removeDraftTask(task.key)}
                            type="button"
                          >
                            <Icon name="trash" />
                          </button>
                        </article>
                      ))}
                    </div>

                    <button className="add-step-button" onClick={addDraftTask} type="button">
                      <Icon name="plus" /> Add a step
                    </button>
                  </>
                )}

                {draftError && <p className="inline-alert draft-alert" role="alert">{draftError}</p>}

                {draft.length > 0 && (
                  <>
                    <div className="review-actions">
                      <button
                        className="discard-button"
                        disabled={isSaving}
                        onClick={() => {
                          setDraft(null);
                          setDraftSource(null);
                          setDraftNotice(null);
                          setDraftError(null);
                          setView("tasks");
                        }}
                        type="button"
                      >
                        Discard draft
                      </button>
                      <button className="approve-button" disabled={isSaving} onClick={() => void approveDraft()} type="button">
                        <Icon name="check" />
                        {isSaving ? "Saving approved tasks…" : `Approve ${draft.length} task${draft.length === 1 ? "" : "s"}`}
                      </button>
                    </div>
                    <p className="review-footnote"><Icon name="lock" /> Only these reviewed tasks will be added to your list.</p>
                  </>
                )}
              </div>
            ) : (
              <div className="saved-view" role="tabpanel">
                {actionError && <p className="inline-alert list-alert" role="alert">{actionError}</p>}
                {visibleTasks.length === 0 ? (
                  <div className="empty-list">
                    <span className="empty-list-icon"><Icon name="inbox" /></span>
                    <p>{statusFilter === "open" ? "Your list has room to breathe." : "No finished tasks just yet."}</p>
                    <span>{statusFilter === "open" ? "Draft a few steps on the left. They’ll land here after you approve." : "When you finish a task, you’ll find it here."}</span>
                  </div>
                ) : (
                  <div className="saved-list">
                    {visibleTasks.map((task, index) => (
                      <article className={`saved-row ${task.status === "done" ? "is-done" : ""}`} key={task.id}>
                        <button
                          aria-label={task.status === "open" ? `Mark ${task.title} as done` : `Reopen ${task.title}`}
                          aria-pressed={task.status === "done"}
                          className={`task-check ${task.status === "done" ? "is-checked" : ""}`}
                          disabled={busyTaskIds.includes(task.id)}
                          onClick={() => void changeTaskStatus(task)}
                          type="button"
                        >
                          {task.status === "done" && <Icon name="check" />}
                        </button>
                        <div className="saved-row-content">
                          <span className="saved-task-title">{task.title}</span>
                          <span className={`saved-task-date ${task.dueDate ? "has-date" : ""}`}>
                            {task.dueDate ? <><Icon name="calendar" />Due {formatDueDate(task.dueDate)}</> : <><span className="date-dot" />No date set</>}
                          </span>
                        </div>
                        <span className="saved-row-number">{String(index + 1).padStart(2, "0")}</span>
                        <button
                          aria-label={`Remove ${task.title}`}
                          className="icon-button saved-delete-button"
                          disabled={busyTaskIds.includes(task.id)}
                          onClick={() => void removeTask(task)}
                          type="button"
                        >
                          <Icon name="trash" />
                        </button>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        </div>

        <footer className="page-footer">
          <span>BUILT FOR CLARITY · NOT FOR NAGGING</span>
          <span>Take a breath. You’ve got this.</span>
        </footer>
      </main>
    </div>
  );
}
