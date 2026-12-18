// NOAA sunrise / sunset. Pure maths; the app has no location access, so the
// caller must supply lat/lon (degrees, east positive) from somewhere else.

const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

export interface SunTimes {
  sunrise: Date | null;
  sunset: Date | null;
  solarNoon: Date;
  dayLengthMin: number; // 0 in polar night, 1440 in midnight sun
  polar: "day" | "night" | null;
}

// `date` selects the local calendar day (its local y/m/d).
export function sunTimes(date: Date, lat: number, lon: number): SunTimes {
  const midnight = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  const jd = midnight / 86400000 + 2440587.5 + 0.5 - lon / 360;
  const T = (jd - 2451545) / 36525;
  const L0 = (((280.46646 + T * (36000.76983 + T * 0.0003032)) % 360) + 360) % 360;
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const Mr = rad(M);
  const C =
    Math.sin(Mr) * (1.914602 - T * (0.004817 + 0.000014 * T)) +
    Math.sin(2 * Mr) * (0.019993 - 0.000101 * T) +
    Math.sin(3 * Mr) * 0.000289;
  const omega = 125.04 - 1934.136 * T;
  const lambda = L0 + C - 0.00569 - 0.00478 * Math.sin(rad(omega));
  const eps0 =
    23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60;
  const eps = eps0 + 0.00256 * Math.cos(rad(omega));
  const decl = Math.asin(Math.sin(rad(eps)) * Math.sin(rad(lambda)));
  const yv = Math.tan(rad(eps) / 2) ** 2;
  const L0r = rad(L0);
  const eqTime =
    4 *
    deg(
      yv * Math.sin(2 * L0r) -
        2 * e * Math.sin(Mr) +
        4 * e * yv * Math.sin(Mr) * Math.cos(2 * L0r) -
        0.5 * yv * yv * Math.sin(4 * L0r) -
        1.25 * e * e * Math.sin(2 * Mr),
    );
  const noonMin = 720 - 4 * lon - eqTime;
  const at = (min: number) => new Date(midnight + min * 60000);
  const latR = rad(lat);
  const cosH = Math.cos(rad(90.833)) / (Math.cos(latR) * Math.cos(decl)) - Math.tan(latR) * Math.tan(decl);
  if (cosH > 1) return { sunrise: null, sunset: null, solarNoon: at(noonMin), dayLengthMin: 0, polar: "night" };
  if (cosH < -1) return { sunrise: null, sunset: null, solarNoon: at(noonMin), dayLengthMin: 1440, polar: "day" };
  const ha = deg(Math.acos(cosH));
  return {
    sunrise: at(noonMin - 4 * ha),
    sunset: at(noonMin + 4 * ha),
    solarNoon: at(noonMin),
    dayLengthMin: 8 * ha,
    polar: null,
  };
}
