import { integer, pgTable, timestamp, varchar, boolean } from "drizzle-orm/pg-core";

export const organizationsTable = pgTable("organizations", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  name: varchar({ length: 255 }).notNull(),
  email: varchar({ length: 255 }).notNull().unique(),
  password: varchar({ length: 255 }).notNull(),
  phone: varchar({ length: 255 }).notNull().unique(),
  address: varchar({ length: 255 }).notNull(),
  registrationNumber: varchar({ length: 255 }),
  inviteCode: varchar({ length: 32 }).notNull().unique(),
  isVerified: boolean().default(false),
  isBlocked: boolean().default(false),

  createdAt: timestamp().defaultNow(),
  updatedAt: timestamp().defaultNow(),
});
