import { desc, eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { organizationsTable } from "../db/schema/organization.js";

export async function createOrganization(org) {
  const res = await db.insert(organizationsTable).values(org).returning();
  return res[0] || null;
}

export async function findOrganizationById(id) {
  const res = await db.select().from(organizationsTable).where(eq(organizationsTable.id, id));
  return res[0] || null;
}

export async function findOrganizationByEmail(email) {
  const res = await db.select().from(organizationsTable).where(eq(organizationsTable.email, email));
  return res[0] || null;
}

export async function findOrganizationByPhone(phone) {
  const res = await db.select().from(organizationsTable).where(eq(organizationsTable.phone, phone));
  return res[0] || null;
}

export async function findOrganizationByInviteCode(inviteCode) {
  const res = await db
    .select()
    .from(organizationsTable)
    .where(eq(organizationsTable.inviteCode, inviteCode));
  return res[0] || null;
}

export async function findVerifiedOrganizations() {
  return await db
    .select({
      id: organizationsTable.id,
      name: organizationsTable.name,
      address: organizationsTable.address,
      registrationNumber: organizationsTable.registrationNumber,
      isVerified: organizationsTable.isVerified,
      createdAt: organizationsTable.createdAt,
    })
    .from(organizationsTable)
    .where(eq(organizationsTable.isVerified, true))
    .orderBy(desc(organizationsTable.createdAt));
}

export async function findAllOrganizations() {
  return await db
    .select({
      id: organizationsTable.id,
      name: organizationsTable.name,
      address: organizationsTable.address,
      registrationNumber: organizationsTable.registrationNumber,
      isVerified: organizationsTable.isVerified,
      createdAt: organizationsTable.createdAt,
    })
    .from(organizationsTable)
    .orderBy(desc(organizationsTable.createdAt));
}

export async function updateOrganization(id, data) {
  const res = await db
    .update(organizationsTable)
    .set({ ...data, updatedAt: new Date() })
    .where(eq(organizationsTable.id, id))
    .returning();
  return res[0] || null;
}
