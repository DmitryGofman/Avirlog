// Roughly where the device is, WITHOUT location access: the main city of its
// time zone. Good enough for sunrise and sunset to within a few tens of
// minutes, which is all the sky and the sun line need. Nothing leaves the
// device and no permission is asked. Unknown zones return null and the app
// falls back to a fixed 06:20 / 19:20 day.
import { moonCrossing, moonTimes } from "@/src/lib/moon";
import { sunTimes } from "@/src/lib/sun";

// IANA zone → [latitude, longitude] of the city it is named for.
const ZONES: Record<string, [number, number]> = {
  "Pacific/Honolulu": [21.3, -157.9], "America/Anchorage": [61.2, -149.9], "America/Los_Angeles": [34.1, -118.2],
  "America/Vancouver": [49.3, -123.1], "America/Tijuana": [32.5, -117.0], "America/Phoenix": [33.4, -112.1],
  "America/Denver": [39.7, -105.0], "America/Edmonton": [53.5, -113.5], "America/Chicago": [41.9, -87.6],
  "America/Mexico_City": [19.4, -99.1], "America/Winnipeg": [49.9, -97.1], "America/New_York": [40.7, -74.0],
  "America/Toronto": [43.7, -79.4], "America/Detroit": [42.3, -83.0], "America/Havana": [23.1, -82.4],
  "America/Bogota": [4.7, -74.1], "America/Lima": [-12.0, -77.0], "America/Panama": [9.0, -79.5],
  "America/Caracas": [10.5, -66.9], "America/Halifax": [44.6, -63.6], "America/Santiago": [-33.4, -70.7],
  "America/La_Paz": [-16.5, -68.1], "America/Puerto_Rico": [18.5, -66.1], "America/Sao_Paulo": [-23.5, -46.6],
  "America/Argentina/Buenos_Aires": [-34.6, -58.4], "America/Montevideo": [-34.9, -56.2], "America/St_Johns": [47.6, -52.7],
  "Atlantic/Reykjavik": [64.1, -21.9], "Atlantic/Azores": [37.7, -25.7], "Atlantic/Canary": [28.1, -15.4],
  "Europe/Lisbon": [38.7, -9.1], "Europe/Dublin": [53.3, -6.3], "Europe/London": [51.5, -0.1],
  "Africa/Casablanca": [33.6, -7.6], "Africa/Accra": [5.6, -0.2], "Africa/Lagos": [6.5, 3.4],
  "Europe/Madrid": [40.4, -3.7], "Europe/Paris": [48.9, 2.4], "Europe/Brussels": [50.8, 4.4],
  "Europe/Amsterdam": [52.4, 4.9], "Europe/Zurich": [47.4, 8.5], "Europe/Rome": [41.9, 12.5],
  "Europe/Berlin": [52.5, 13.4], "Europe/Copenhagen": [55.7, 12.6], "Europe/Oslo": [59.9, 10.8],
  "Europe/Stockholm": [59.3, 18.1], "Europe/Vienna": [48.2, 16.4], "Europe/Prague": [50.1, 14.4],
  "Europe/Budapest": [47.5, 19.0], "Europe/Warsaw": [52.2, 21.0], "Europe/Belgrade": [44.8, 20.5],
  "Europe/Athens": [38.0, 23.7], "Europe/Sofia": [42.7, 23.3], "Europe/Bucharest": [44.4, 26.1],
  "Europe/Helsinki": [60.2, 24.9], "Europe/Riga": [56.9, 24.1], "Europe/Vilnius": [54.7, 25.3],
  "Europe/Tallinn": [59.4, 24.8], "Europe/Kiev": [50.5, 30.5], "Europe/Kyiv": [50.5, 30.5],
  "Europe/Istanbul": [41.0, 29.0], "Europe/Minsk": [53.9, 27.6], "Europe/Moscow": [55.8, 37.6],
  "Africa/Cairo": [30.0, 31.2], "Africa/Johannesburg": [-26.2, 28.0], "Africa/Nairobi": [-1.3, 36.8],
  "Africa/Addis_Ababa": [9.0, 38.7], "Africa/Algiers": [36.8, 3.1], "Africa/Tunis": [36.8, 10.2],
  "Asia/Jerusalem": [31.8, 35.2], "Asia/Tel_Aviv": [32.1, 34.8], "Asia/Beirut": [33.9, 35.5],
  "Asia/Amman": [31.9, 35.9], "Asia/Baghdad": [33.3, 44.4], "Asia/Riyadh": [24.7, 46.7],
  "Asia/Tehran": [35.7, 51.4], "Asia/Dubai": [25.2, 55.3], "Asia/Baku": [40.4, 49.9],
  "Asia/Tbilisi": [41.7, 44.8], "Asia/Yerevan": [40.2, 44.5], "Asia/Karachi": [24.9, 67.0],
  "Asia/Tashkent": [41.3, 69.2], "Asia/Kolkata": [22.6, 88.4], "Asia/Calcutta": [22.6, 88.4],
  "Asia/Colombo": [6.9, 79.9], "Asia/Kathmandu": [27.7, 85.3], "Asia/Dhaka": [23.8, 90.4],
  "Asia/Almaty": [43.2, 76.9], "Asia/Bangkok": [13.8, 100.5], "Asia/Ho_Chi_Minh": [10.8, 106.7],
  "Asia/Jakarta": [-6.2, 106.8], "Asia/Singapore": [1.4, 103.8], "Asia/Kuala_Lumpur": [3.1, 101.7],
  "Asia/Hong_Kong": [22.3, 114.2], "Asia/Shanghai": [31.2, 121.5], "Asia/Taipei": [25.0, 121.6],
  "Asia/Manila": [14.6, 121.0], "Australia/Perth": [-31.9, 115.9], "Asia/Seoul": [37.6, 127.0],
  "Asia/Tokyo": [35.7, 139.7], "Australia/Adelaide": [-34.9, 138.6], "Australia/Darwin": [-12.5, 130.8],
  "Australia/Brisbane": [-27.5, 153.0], "Australia/Sydney": [-33.9, 151.2], "Australia/Melbourne": [-37.8, 145.0],
  "Australia/Hobart": [-42.9, 147.3], "Pacific/Auckland": [-36.8, 174.8], "Pacific/Fiji": [-18.1, 178.4],
};

export function approximatePlace(): { lat: number; lon: number; city: string } | null {
  let zone = "";
  try {
    zone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";
  } catch {
    return null;
  }
  const at = ZONES[zone];
  if (!at) return null;
  return { lat: at[0], lon: at[1], city: (zone.split("/").pop() ?? "").replace(/_/g, " ") };
}

export interface LocalSun {
  sunriseMin: number; // minutes since local midnight
  sunsetMin: number;
  city: string | null; // null = the fixed fallback day
}

const FALLBACK: LocalSun = { sunriseMin: 6 * 60 + 20, sunsetMin: 19 * 60 + 20, city: null };

export function localSun(now: Date = new Date()): LocalSun {
  const place = approximatePlace();
  if (!place) return FALLBACK;
  const t = sunTimes(now, place.lat, place.lon);
  if (!t.sunrise || !t.sunset) return FALLBACK;
  const mins = (d: Date) => d.getHours() * 60 + d.getMinutes();
  const sunriseMin = mins(t.sunrise);
  const sunsetMin = mins(t.sunset);
  // A zone whose city is far from the device can give nonsense; keep a sane day.
  if (!(sunriseMin < sunsetMin)) return FALLBACK;
  return { sunriseMin, sunsetMin, city: place.city };
}

// The sky palette in sky.ts is drawn for a day with sunrise at 06:20 and
// sunset at 19:20. Stretch the real clock onto that day, so the scene's dawn
// lands on the real sunrise and its dusk on the real sunset.
const REF_RISE = 6 * 60 + 20;
const REF_SET = 19 * 60 + 20;

export function solarMinutes(clockMin: number, sun: LocalSun): number {
  const { sunriseMin: r, sunsetMin: s } = sun;
  if (clockMin < r) return (clockMin / r) * REF_RISE;
  if (clockMin < s) return REF_RISE + ((clockMin - r) / (s - r)) * (REF_SET - REF_RISE);
  return REF_SET + ((clockMin - s) / (1440 - s)) * (1440 - REF_SET);
}

export function clockLabel(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return `${h}:${String(m).padStart(2, "0")}`;
}

export interface LocalMoon {
  riseMin: number | null; // minutes since local midnight; null = not today
  setMin: number | null;
  // 0 at moonrise → 1 at moonset while the moon is up; null while it is down.
  crossing: number | null;
}

// null when the place is unknown.
export function localMoon(now: Date = new Date()): LocalMoon | null {
  const place = approximatePlace();
  if (!place) return null;
  const t = moonTimes(now, place.lat, place.lon);
  const mins = (d: Date | null) => (d ? d.getHours() * 60 + d.getMinutes() : null);
  return {
    riseMin: mins(t.rise),
    setMin: mins(t.set),
    crossing: moonCrossing(now.getTime(), place.lat, place.lon),
  };
}
