import { db } from "@/db";
import { tasks } from "@/db/schema";
import TaskPlanner from "./task-planner";
import { desc } from "drizzle-orm";

export const dynamic = "force-dynamic";

export default async function HomePage() {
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