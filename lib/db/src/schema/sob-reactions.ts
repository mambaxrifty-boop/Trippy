import { pgTable, text, integer, timestamp } from "drizzle-orm/pg-core";

export const messageSobCountsTable = pgTable("message_sob_counts", {
  messageId: text("message_id").primaryKey(),
  targetUserId: text("target_user_id").notNull(),
  sobCount: integer("sob_count").notNull().default(0),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export type MessageSobCount = typeof messageSobCountsTable.$inferSelect;
