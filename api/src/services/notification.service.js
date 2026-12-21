import { and, eq, gte, sql } from "drizzle-orm";
import { db } from "../db/index.js";
import { organizationsTable } from "../db/schema/organization.js";
import { volunteersTable } from "../db/schema/volunteer.js";
import {
  distanceMetersSql,
  NEARBY_DONATION_RADIUS_METERS,
} from "../lib/location.helper.js";
import { NOTIFICATION_EVENTS } from "../socket/events.js";
import { getIO } from "../socket/io.js";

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

  const sixHoursAgo = new Date(Date.now() - 6 * 60 * 60 * 1000);
  const distanceMeters = distanceMetersSql(
    donation.lat,
    donation.lng,
    volunteersTable.lat,
    volunteersTable.lng
  );

  const nearbyVolunteers = await db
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

  const io = getIO();
  for (const volunteer of nearbyVolunteers) {
    io.to(`user:volunteer:${volunteer.id}`).emit(NOTIFICATION_EVENTS.DONATION_NEW, {
      donationId: donation.id,
    });
  }

  return nearbyVolunteers.length;
}
