import { desc, eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { donationTable } from "../db/schema/donations.js";
import { usersTable } from "../db/schema/user.js";

const donationWithDonorSelect = {
    id: donationTable.id,
    userId: donationTable.userId,
    imageUrl: donationTable.imageUrl,
    title: donationTable.title,
    amount: donationTable.amount,
    pickupLocation: donationTable.pickupLocation,
    collectBy: donationTable.collectBy,
    notes: donationTable.notes,
    status: donationTable.status,
    createdAt: donationTable.createdAt,
    updatedAt: donationTable.updatedAt,
    donorName: usersTable.name,
    donorPhone: usersTable.phone,
    donorAddress: usersTable.address,
};

export async function createDonation(donation) {
    try {
        return await db.insert(donationTable).values(donation).returning();
    } catch (error) {
        console.error("Error creating donation:", error);
        throw error;
    }
}

export async function findAllDonations() {
    try {
        return await db
            .select(donationWithDonorSelect)
            .from(donationTable)
            .leftJoin(usersTable, eq(donationTable.userId, usersTable.id))
            .orderBy(desc(donationTable.createdAt));
    } catch (error) {
        console.error("Error fetching all donations:", error);
        throw error;
    }
}

export async function findDonationsByUserId(userId) {
    try {
        return await db
            .select(donationWithDonorSelect)
            .from(donationTable)
            .leftJoin(usersTable, eq(donationTable.userId, usersTable.id))
            .where(eq(donationTable.userId, userId))
            .orderBy(desc(donationTable.createdAt));
    } catch (error) {
        console.error("Error fetching donations by user ID:", error);
        throw error;
    }
}

export async function findDonationById(id) {
    try {
        const res = await db
            .select(donationWithDonorSelect)
            .from(donationTable)
            .leftJoin(usersTable, eq(donationTable.userId, usersTable.id))
            .where(eq(donationTable.id, id));
        return res[0] || null;
    } catch (error) {
        console.error("Error fetching donation by ID:", error);
        throw error;
    }
}

export async function findDonationsByStatus(status) {
    try {
        return await db
            .select(donationWithDonorSelect)
            .from(donationTable)
            .leftJoin(usersTable, eq(donationTable.userId, usersTable.id))
            .where(eq(donationTable.status, status))
            .orderBy(desc(donationTable.createdAt));
    } catch (error) {
        console.error("Error fetching donations by status:", error);
        throw error;
    }
}

export async function updateDonation(id, updatedDonation) {
    try {
        const res = await db
            .update(donationTable)
            .set({ ...updatedDonation, updatedAt: new Date() })
            .where(eq(donationTable.id, id))
            .returning();
        return res[0] || null;
    } catch (error) {
        console.error("Error updating donation:", error);
        throw error;
    }
}

export async function deleteDonation(id) {
    try {
        const res = await db
            .delete(donationTable)
            .where(eq(donationTable.id, id))
            .returning();
        return res[0] || null;
    } catch (error) {
        console.error("Error deleting donation:", error);
        throw error;
    }
}