/** Which side of the train to sit on. Sides are for someone facing the way the train is going. */
type Side = "left" | "right";

/** Approximate latitude and longitude: only the direction between stations matters here. */
const PLACES: Record<string, [number, number]> = {
  ALM: [55.39, -1.64], BWK: [55.77, -2.01], BHM: [52.48, -1.9], CLS: [54.85, -1.58],
  DAR: [54.52, -1.55], DON: [53.52, -1.14], DHM: [54.78, -1.58], EDB: [55.95, -3.19],
  GLC: [55.86, -4.26], HUD: [53.65, -1.78], HUL: [53.74, -0.35], LDS: [53.79, -1.55],
  LIV: [53.41, -2.98], KGX: [51.53, -0.12], MIA: [53.37, -2.27], MAN: [53.48, -2.23],
  MCV: [53.49, -2.24], MBR: [54.58, -1.23], MPT: [55.16, -1.68], NCL: [54.97, -1.62],
  NTR: [54.33, -1.44], PBO: [52.57, -0.25], SCA: [54.28, -0.41], SHF: [53.38, -1.46],
  SUN: [54.91, -1.38], THI: [54.23, -1.37], YRK: [53.96, -1.09],
};

const rad = Math.PI / 180;

/** Sun position in degrees, good to about a degree. */
export function sun(ms: number, lat: number, lon: number) {
  const n = ms / 86_400_000 + 2440587.5 - 2451545;
  const g = (357.528 + 0.9856003 * n) * rad;
  const ecliptic = (280.46 + 0.9856474 * n + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad;
  const tilt = 23.439 * rad;
  const ra = Math.atan2(Math.cos(tilt) * Math.sin(ecliptic), Math.cos(ecliptic));
  const dec = Math.asin(Math.sin(tilt) * Math.sin(ecliptic));
  const hour = (280.46 + 360.985647 * n + lon) * rad - ra;
  const altitude = Math.asin(
    Math.sin(lat * rad) * Math.sin(dec) + Math.cos(lat * rad) * Math.cos(dec) * Math.cos(hour),
  );
  const azimuth = Math.atan2(
    -Math.sin(hour),
    Math.tan(dec) * Math.cos(lat * rad) - Math.sin(lat * rad) * Math.cos(hour),
  );
  return { altitude: altitude / rad, azimuth: (azimuth / rad + 360) % 360 };
}

/** The side a low, dazzling sun will be on, or null if it's down, high, or straight ahead. */
export function glareSide(from: string, to: string, ms: number): Side | null {
  const [a, b] = [PLACES[from], PLACES[to]];
  if (!a || !b) return null;
  const lat = (a[0] + b[0]) / 2;
  const lon = (a[1] + b[1]) / 2;
  const { altitude, azimuth } = sun(ms, lat, lon);
  if (altitude < 0 || altitude > 25) return null;
  const heading = Math.atan2((b[1] - a[1]) * Math.cos(lat * rad), b[0] - a[0]) / rad;
  const offset = (azimuth - heading + 540) % 360 - 180;
  if (Math.abs(offset) < 15 || Math.abs(offset) > 165) return null;
  return offset < 0 ? "left" : "right";
}

const NORTH = ["EDB", "BWK", "ALM", "MPT", "NCL", "CLS"];
const SOUTH = ["DAR", "NTR", "THI", "YRK", "LDS", "DON", "PBO", "KGX", "HUD", "MCV", "MAN", "MIA", "LIV", "SHF", "BHM"];

/** Durham's viaduct looks east over the city to the cathedral. */
export function cathedralSide(from: string, to: string): Side | null {
  if (NORTH.includes(from) && SOUTH.includes(to)) return "left";
  if (SOUTH.includes(from) && NORTH.includes(to)) return "right";
  return null;
}
