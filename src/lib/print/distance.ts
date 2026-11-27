/** Estimasi jarak. Murni fungsi, aman dipakai client maupun server. */

const EARTH_RADIUS_KM = 6371.0088;

/** Faktor koreksi kasar jarak lurus → jarak jalan. */
export const ROAD_DISTANCE_FACTOR = 1.3;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/** Jarak garis lurus (haversine) dalam km. */
export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a)));
}

/**
 * Estimasi jarak tempuh. Belum memakai routing engine; dikalibrasi dengan
 * faktor 1,3 supaya tidak terlalu optimistis untuk jalan kota.
 */
export function estimateRoadDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  return roundDistance(haversineKm(lat1, lng1, lat2, lng2) * ROAD_DISTANCE_FACTOR);
}

export function roundDistance(km: number): number {
  return Math.round(km * 100) / 100;
}

export function isFiniteCoordinate(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function isValidLatitude(value: number): boolean {
  return value >= -90 && value <= 90;
}

export function isValidLongitude(value: number): boolean {
  return value >= -180 && value <= 180;
}
