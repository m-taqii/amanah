import { integer, pgTable, timestamp, varchar, boolean, doublePrecision } from "drizzle-orm/pg-core";
import { organizationsTable } from "./organization.js";

export const volunteersTable = pgTable("volunteers", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  name: varchar({ length: 255 }).notNull(),
  email: varchar({ length: 255 }).notNull().unique(),
  password: varchar({ length: 255 }).notNull(),
  phone: varchar({ length: 255 }).notNull().unique(),
  address: varchar({ length: 255 }).notNull(),
  organizationId: integer()
    .notNull()
    .references(() => organizationsTable.id, { onDelete: "cascade" }),
  lat: doublePrecision("lat"),
  lng: doublePrecision("lng"),
  locationUpdatedAt: timestamp(),
  profilePicture: varchar({ length: 255 }),
  isVerified: boolean().default(false),
  isBlocked: boolean().default(false),

  createdAt: timestamp().defaultNow(),
  updatedAt: timestamp().defaultNow(),
});
