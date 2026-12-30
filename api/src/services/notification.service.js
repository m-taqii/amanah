import { and, eq, gte, sql } from "drizzle-orm";
import { db } from "../db/index.js";
import { organizationsTable } from "../db/schema/organization.js";
import { volunteersTable } from "../db/schema/volunteer.js";
import {
  distanceMetersSql,
  NEARBY_DONATION_RADIUS_METERS,
} from "../lib/location.helper.js";
import { NOTIFICATION_EVENTS } from "../socket/events.js";
import { getIO, getIOOrNull } from "../socket/io.js";

const SIX_HOURS_MS = 6 * 60 * 60 * 1000;

/** Construct a minimal, non-sensitive socket payload (never includes pickupOtp or PII). */
export function buildSafeDonationEventPayload(donation) {
  return {
    donationId: donation.id,
    status: donation.status,
    isOtpVerified: Boolean(donation.otpVerifiedAt || donation.isOtpVerified),
    claimedBy: donation.claimedBy ?? null,
    updatedAt: donation.updatedAt
      ? new Date(donation.updatedAt).toISOString()
      : new Date().toISOString(),
  };
}

async function findNearbyEligibleVolunteerIds(
  lat,
  lng,
  radiusMeters = NEARBY_DONATION_RADIUS_METERS
) {
  if (
    !Number.isFinite(radiusMeters) ||
    radiusMeters <= 0 ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lng)
  ) {
    return [];
  }

  const sixHoursAgo = new Date(Date.now() - SIX_HOURS_MS);
  const distanceMeters = distanceMetersSql(
    lat,
    lng,
    volunteersTable.lat,
    volunteersTable.lng
  );

  const rows = await db
    .select({ id: volunteersTable.id })
    .from(volunteersTable)
    .innerJoin(
      organizationsTable,
      eq(volunteersTable.organizationId, organizationsTable.id)
    )
    .where(
      and(
        eq(volunteersTable.isVerified, true),
        eq(volunteersTable.isBlocked, false),
        eq(organizationsTable.isVerified, true),
        eq(organizationsTable.isBlocked, false),
        gte(volunteersTable.locationUpdatedAt, sixHoursAgo),
        sql`${distanceMeters} <= ${radiusMeters}`
      )
    );

  return rows.map((row) => row.id);
}

function emitToRooms(io, rooms, event, payload) {
  let emittedCount = 0;
  for (const room of rooms) {
    io.to(room).emit(event, payload);
    emittedCount += 1;
  }
  return emittedCount;
}

export async function notifyNearbyVolunteers(
  donation,
  radiusMeters = NEARBY_DONATION_RADIUS_METERS
) {
  if (!donation?.id || donation.status !== "available") {
    return 0;
  }
  if (
    !Number.isFinite(radiusMeters) ||
    radiusMeters <= 0 ||
    !Number.isFinite(donation.lat) ||
    !Number.isFinite(donation.lng)
  ) {
    throw new TypeError("A valid donation location and positive radius are required");
  }

  const nearbyVolunteerIds = await findNearbyEligibleVolunteerIds(
    donation.lat,
    donation.lng,
    radiusMeters
  );

  const io = getIO();
  const rooms = new Set(nearbyVolunteerIds.map((id) => `user:volunteer:${id}`));
  return emitToRooms(io, rooms, NOTIFICATION_EVENTS.DONATION_NEW, {
    donationId: donation.id,
  });
}

export async function notifyDonationUpdated(donation, options = {}) {
  if (!donation?.id) return 0;

  const io = getIOOrNull();
  if (!io) return 0;

  const {
    previousClaimedBy = null,
    previousOrganizationId = null,
    previousLat = null,
    previousLng = null,
    notifyNearby = false,
    radiusMeters = NEARBY_DONATION_RADIUS_METERS,
  } = options;

  const rooms = new Set();
  if (donation.donorId) {
    rooms.add(`user:donor:${donation.donorId}`);
  }
  if (donation.claimedBy) {
    rooms.add(`user:volunteer:${donation.claimedBy}`);
  }
  if (previousClaimedBy) {
    rooms.add(`user:volunteer:${previousClaimedBy}`);
  }
  if (donation.claimerOrganizationId) {
    rooms.add(`user:organization:${donation.claimerOrganizationId}`);
  }
  if (previousOrganizationId) {
    rooms.add(`user:organization:${previousOrganizationId}`);
  }

  if (notifyNearby) {
    const nearbyIds = await findNearbyEligibleVolunteerIds(
      donation.lat,
      donation.lng,
      radiusMeters
    );
    for (const id of nearbyIds) {
      rooms.add(`user:volunteer:${id}`);
    }

    const coordsChanged =
      Number.isFinite(previousLat) &&
      Number.isFinite(previousLng) &&
      (previousLat !== donation.lat || previousLng !== donation.lng);

    if (coordsChanged) {
      const previousNearbyIds = await findNearbyEligibleVolunteerIds(
        previousLat,
        previousLng,
        radiusMeters
      );
      for (const id of previousNearbyIds) {
        rooms.add(`user:volunteer:${id}`);
      }
    }
  }

  const payload = buildSafeDonationEventPayload(donation);
  return emitToRooms(io, rooms, NOTIFICATION_EVENTS.DONATION_UPDATED, payload);
}

export async function notifyDonationDeleted(
  donation,
  radiusMeters = NEARBY_DONATION_RADIUS_METERS
) {
  if (!donation?.id) return 0;

  const io = getIOOrNull();
  if (!io) return 0;

  const rooms = new Set();
  if (donation.donorId) {
    rooms.add(`user:donor:${donation.donorId}`);
  }
  if (donation.claimedBy) {
    rooms.add(`user:volunteer:${donation.claimedBy}`);
  }
  if (donation.claimerOrganizationId) {
    rooms.add(`user:organization:${donation.claimerOrganizationId}`);
  }

  if (donation.status === "available") {
    const nearbyIds = await findNearbyEligibleVolunteerIds(
      donation.lat,
      donation.lng,
      radiusMeters
    );
    for (const id of nearbyIds) {
      rooms.add(`user:volunteer:${id}`);
    }
  }

  return emitToRooms(io, rooms, NOTIFICATION_EVENTS.DONATION_DELETED, {
    donationId: donation.id,
  });
}
