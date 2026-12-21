import { sql } from "drizzle-orm";

export const NEARBY_DONATION_RADIUS_METERS = 5000;

export function parseCoordinates(latInput, lngInput) {
  if (
    latInput === undefined ||
    latInput === null ||
    String(latInput).trim() === "" ||
    lngInput === undefined ||
    lngInput === null ||
    String(lngInput).trim() === ""
  ) {
    return { error: "Valid pickup coordinates (lat, lng) are required" };
  }

  const lat = Number(latInput);
  const lng = Number(lngInput);

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return { error: "Coordinates (lat, lng) must be valid numbers" };
  }
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return { error: "Coordinates out of valid range (lat: -90..90, lng: -180..180)" };
  }

  return { lat, lng };
}

export function distanceMetersSql(originLat, originLng, targetLat, targetLng) {
  return sql`
    6371000 * acos(greatest(-1, least(1,
      cos(radians(${originLat}::float8)) * cos(radians(${targetLat}))
      * cos(radians(${targetLng}) - radians(${originLng}::float8))
      + sin(radians(${originLat}::float8)) * sin(radians(${targetLat}))
    )))
  `;
}
