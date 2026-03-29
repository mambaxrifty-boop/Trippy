import { pgTable, text, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const sobsTable = pgTable("sobs", {
  userId: text("user_id").primaryKey(),
  username: text("username").notNull(),
  displayName: text("display_name").notNull(),
  sobCount: integer("sob_count").notNull().default(0),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertSobSchema = createInsertSchema(sobsTable).omit({ updatedAt: true });
export type InsertSob = z.infer<typeof insertSobSchema>;
export type Sob = typeof sobsTable.$inferSelect;
