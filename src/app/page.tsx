import { listTasks, type TaskRecord } from "@/lib/task-storage";
import TaskPlanner from "./task-planner";
import { Suspense } from "react";

async function TaskPlannerWithTasks() {
  let initialTasks: TaskRecord[] = [];
  let initialLoadError: string | null = null;

  try {
    initialTasks = await listTasks();
  } catch (error) {
    console.error("Failed to load saved tasks:", error);
    initialLoadError = "Your saved tasks could not be loaded. Check server logs for details.";
  }

  return (
    <TaskPlanner
      initialTasks={initialTasks}
      initialLoadError={initialLoadError}
    />
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<main className="main-wrap">Loading tasks...</main>}>
      <TaskPlannerWithTasks />
    </Suspense>
  );
}