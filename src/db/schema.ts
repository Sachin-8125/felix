import {
    date,
    pgEnum,
    pgTable,
    timestamp,
    uuid,
    varchar
} from "drizzle-orm/pg-core";

export const taskStatus = pgEnum("task_status", ["open", "done"]);

export const tasks = pgTable("tasks", {
    id: uuid('id').defaultRandom().primaryKey(),
    title: varchar("title", {length: 200}).notNull(),
    dueDate: date("due_date"),
    status: taskStatus("status").notNull().default("open"),
    createdAt: timestamp("created_at", {withTimezone: true}).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", {withTimezone: true}).notNull().defaultNow()
});

export type TaskRecord = typeof tasks.$inferSelect;