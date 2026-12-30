import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "../db/index.js";
import { donationTable } from "../db/schema/donations.js";
import { donorsTable } from "../db/schema/donor.js";
import { organizationsTable } from "../db/schema/organization.js";
import { volunteersTable } from "../db/schema/volunteer.js";
import {
    distanceMetersSql,
    NEARBY_DONATION_RADIUS_METERS,
} from "../lib/location.helper.js";

const donationWithPartiesSelect = {
    id: donationTable.id,
    donorId: donationTable.donorId,
    imageUrl: donationTable.imageUrl,
    title: donationTable.title,
    amount: donationTable.amount,
    lat: donationTable.lat,
    lng: donationTable.lng,
    pickupLocation: donationTable.pickupLocation,
    collectBy: donationTable.collectBy,
    notes: donationTable.notes,
    status: donationTable.status,
    claimedBy: donationTable.claimedBy,
    pickupOtp: donationTable.pickupOtp,
    otpVerifiedAt: donationTable.otpVerifiedAt,
    rejectionReason: donationTable.rejectionReason,
    rejectedAt: donationTable.rejectedAt,
    createdAt: donationTable.createdAt,
    updatedAt: donationTable.updatedAt,
    donorName: donorsTable.name,
    donorPhone: donorsTable.phone,
    donorAddress: donorsTable.address,
    claimerName: volunteersTable.name,
    claimerOrganizationId: volunteersTable.organizationId,
    claimerOrganization: organizationsTable.name,
    claimerPhone: volunteersTable.phone,
    claimerAddress: organizationsTable.address,
};

export async function createDonation(donation) {
    try {
        return await db.insert(donationTable).values(donation).returning();
    } catch (error) {
        console.error("Error creating donation:", error);
        throw error;
    }
}

function selectDonationsWithParties() {
    return db
        .select(donationWithPartiesSelect)
        .from(donationTable)
        .leftJoin(donorsTable, eq(donationTable.donorId, donorsTable.id))
        .leftJoin(volunteersTable, eq(donationTable.claimedBy, volunteersTable.id))
        .leftJoin(organizationsTable, eq(volunteersTable.organizationId, organizationsTable.id));
}

export async function findAllDonations() {
    try {
        return await selectDonationsWithParties().orderBy(desc(donationTable.createdAt));
    } catch (error) {
        console.error("Error fetching all donations:", error);
        throw error;
    }
}

export async function findNearbyAvailableDonations(lat, lng) {
    try {
        const distanceMeters = distanceMetersSql(
            lat,
            lng,
            donationTable.lat,
            donationTable.lng
        );
        return await selectDonationsWithParties()
            .where(
                and(
                    eq(donationTable.status, "available"),
                    sql`${distanceMeters} <= ${NEARBY_DONATION_RADIUS_METERS}`
                )
            )
            .orderBy(desc(donationTable.createdAt));
    } catch (error) {
        console.error("Error fetching nearby donations:", error);
        throw error;
    }
}

export async function findDonationsByDonorId(donorId) {
    try {
        return await db
            .select(donationWithPartiesSelect)
            .from(donationTable)
            .leftJoin(donorsTable, eq(donationTable.donorId, donorsTable.id))
            .leftJoin(volunteersTable, eq(donationTable.claimedBy, volunteersTable.id))
            .leftJoin(organizationsTable, eq(volunteersTable.organizationId, organizationsTable.id))
            .where(eq(donationTable.donorId, donorId))
            .orderBy(desc(donationTable.createdAt));
    } catch (error) {
        console.error("Error fetching donations by donor ID:", error);
        throw error;
    }
}

export async function findDonationsClaimedByVolunteerId(volunteerId) {
    try {
        return await db
            .select(donationWithPartiesSelect)
            .from(donationTable)
            .leftJoin(donorsTable, eq(donationTable.donorId, donorsTable.id))
            .leftJoin(volunteersTable, eq(donationTable.claimedBy, volunteersTable.id))
            .leftJoin(organizationsTable, eq(volunteersTable.organizationId, organizationsTable.id))
            .where(eq(donationTable.claimedBy, volunteerId))
            .orderBy(desc(donationTable.updatedAt));
    } catch (error) {
        console.error("Error fetching claimed donations by volunteer ID:", error);
        throw error;
    }
}

export async function findDonationsClaimedByOrganizationId(organizationId) {
    try {
        return await db
            .select(donationWithPartiesSelect)
            .from(donationTable)
            .leftJoin(donorsTable, eq(donationTable.donorId, donorsTable.id))
            .leftJoin(volunteersTable, eq(donationTable.claimedBy, volunteersTable.id))
            .leftJoin(organizationsTable, eq(volunteersTable.organizationId, organizationsTable.id))
            .where(eq(volunteersTable.organizationId, organizationId))
            .orderBy(desc(donationTable.updatedAt));
    } catch (error) {
        console.error("Error fetching claimed donations by organization ID:", error);
        throw error;
    }
}

export async function findDonationById(id) {
    try {
        const res = await db
            .select(donationWithPartiesSelect)
            .from(donationTable)
            .leftJoin(donorsTable, eq(donationTable.donorId, donorsTable.id))
            .leftJoin(volunteersTable, eq(donationTable.claimedBy, volunteersTable.id))
            .leftJoin(organizationsTable, eq(volunteersTable.organizationId, organizationsTable.id))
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
            .select(donationWithPartiesSelect)
            .from(donationTable)
            .leftJoin(donorsTable, eq(donationTable.donorId, donorsTable.id))
            .leftJoin(volunteersTable, eq(donationTable.claimedBy, volunteersTable.id))
            .leftJoin(organizationsTable, eq(volunteersTable.organizationId, organizationsTable.id))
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

/** Atomically claim an available donation so concurrent claims cannot overwrite each other. */
export async function claimDonationAtomically(id, updates) {
    try {
        const res = await db
            .update(donationTable)
            .set({ ...updates, status: "claimed", updatedAt: new Date() })
            .where(and(eq(donationTable.id, id), eq(donationTable.status, "available")))
            .returning();
        return res[0] || null;
    } catch (error) {
        console.error("Error claiming donation atomically:", error);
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
