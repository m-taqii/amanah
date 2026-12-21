import { integer, pgTable, timestamp, varchar, pgEnum, doublePrecision } from "drizzle-orm/pg-core";
import { donorsTable } from "./donor.js";
import { volunteersTable } from "./volunteer.js";

export const donationStatusEnum = pgEnum("donation_status", [
    "available",
    "claimed",
    "collected",
    "delivered",
    "rejected",
    "expired",
]);

export const donationTable = pgTable("donations", {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    donorId: integer()
        .notNull()
        .references(() => donorsTable.id, { onDelete: "cascade" }),
    imageUrl: varchar({ length: 255 }).notNull(),
    title: varchar({ length: 255 }).notNull(),
    amount: integer().notNull(),
    lat: doublePrecision("lat"),
    lng: doublePrecision("lng"),
    pickupLocation: varchar({ length: 255 }),
    collectBy: timestamp().notNull(),
    notes: varchar({ length: 255 }),
    status: donationStatusEnum().notNull(),
    claimedBy: integer().references(() => volunteersTable.id, { onDelete: "set null" }),
    pickupOtp: varchar({ length: 6 }),
    otpVerifiedAt: timestamp(),
    rejectionReason: varchar({ length: 500 }),
    rejectedAt: timestamp(),
    createdAt: timestamp().defaultNow(),
    updatedAt: timestamp().defaultNow(),
});
