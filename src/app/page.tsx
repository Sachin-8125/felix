import { db } from "@/db";
import { tasks } from "@/db/schema";
import TaskPlanner from "./task-planner";
import { desc } from "drizzle-orm";
import { Suspense } from "react";

async function TaskPlannerWithTasks() {
  const initialTasks = await db
    .select({
      id: tasks.id,
      title: tasks.title,
      dueDate: tasks.dueDate,
      status: tasks.status,
    })
    .from(tasks)
    .orderBy(desc(tasks.createdAt))
    .limit(100);

  return <TaskPlanner initialTasks={initialTasks} />;
}

export default function HomePage() {
  return (
    <Suspense fallback={<main className="main-wrap">Loading tasks...</main>}>
      <TaskPlannerWithTasks />
    </Suspense>
  );
}