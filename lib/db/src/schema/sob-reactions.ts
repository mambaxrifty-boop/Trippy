import { pgTable, text, timestamp, primaryKey } from "drizzle-orm/pg-core";

export const sobReactionsTable = pgTable("sob_reactions", {
  messageId: text("message_id").notNull(),
  reactorUserId: text("reactor_user_id").notNull(),
  targetUserId: text("target_user_id").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.messageId, t.reactorUserId] }),
]);

export type SobReaction = typeof sobReactionsTable.$inferSelect;
