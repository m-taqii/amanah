import { eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { donorsTable } from "../db/schema/donor.js";

export async function createDonor(donor) {
  const res = await db.insert(donorsTable).values(donor).returning();
  return res[0] || null;
}

export async function findDonorByEmail(email) {
  const res = await db.select().from(donorsTable).where(eq(donorsTable.email, email));
  return res[0] || null;
}

export async function findDonorByPhone(phone) {
  const res = await db.select().from(donorsTable).where(eq(donorsTable.phone, phone));
  return res[0] || null;
}

export async function findDonorById(id) {
  const res = await db.select().from(donorsTable).where(eq(donorsTable.id, id));
  return res[0] || null;
}

export async function updateDonor(id, data) {
  const res = await db
    .update(donorsTable)
    .set({ ...data, updatedAt: new Date() })
    .where(eq(donorsTable.id, id))
    .returning();
  return res[0] || null;
}
