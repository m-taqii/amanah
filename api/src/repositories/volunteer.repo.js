import { desc, eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { volunteersTable } from "../db/schema/volunteer.js";

export async function createVolunteer(volunteer) {
  const res = await db.insert(volunteersTable).values(volunteer).returning();
  return res[0] || null;
}

export async function findVolunteerByEmail(email) {
  const res = await db.select().from(volunteersTable).where(eq(volunteersTable.email, email));
  return res[0] || null;
}

export async function findVolunteerByPhone(phone) {
  const res = await db.select().from(volunteersTable).where(eq(volunteersTable.phone, phone));
  return res[0] || null;
}

export async function findVolunteerById(id) {
  const res = await db.select().from(volunteersTable).where(eq(volunteersTable.id, id));
  return res[0] || null;
}

export async function findVolunteersByOrganizationId(organizationId) {
  return await db
    .select({
      id: volunteersTable.id,
      name: volunteersTable.name,
      email: volunteersTable.email,
      phone: volunteersTable.phone,
      address: volunteersTable.address,
      organizationId: volunteersTable.organizationId,
      lat: volunteersTable.lat,
      lng: volunteersTable.lng,
      locationUpdatedAt: volunteersTable.locationUpdatedAt,
      isVerified: volunteersTable.isVerified,
      isBlocked: volunteersTable.isBlocked,
      createdAt: volunteersTable.createdAt,
    })
    .from(volunteersTable)
    .where(eq(volunteersTable.organizationId, organizationId))
    .orderBy(desc(volunteersTable.createdAt));
}

export async function updateVolunteer(id, data) {
  const res = await db
    .update(volunteersTable)
    .set({ ...data, updatedAt: new Date() })
    .where(eq(volunteersTable.id, id))
    .returning();
  return res[0] || null;
}

export async function deleteVolunteer(id) {
  const res = await db
    .delete(volunteersTable)
    .where(eq(volunteersTable.id, id))
    .returning();
  return res[0] || null;
}
