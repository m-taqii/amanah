import { integer, pgTable, timestamp, varchar, boolean } from "drizzle-orm/pg-core";

export const donorsTable = pgTable("donors", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  name: varchar({ length: 255 }).notNull(),
  email: varchar({ length: 255 }).notNull().unique(),
  password: varchar({ length: 255 }).notNull(),
  phone: varchar({ length: 255 }).notNull().unique(),
  address: varchar({ length: 255 }).notNull(),
  profilePicture: varchar({ length: 255 }),
  isBlocked: boolean().default(false),

  createdAt: timestamp().defaultNow(),
  updatedAt: timestamp().defaultNow(),
});
