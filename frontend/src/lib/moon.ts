// Where the moon is, and when it rises and sets. Low-precision lunar position
// (the well-known SunCalc formulas): good to a few minutes, which is all a
// "moonrise 14:20" line and a moon drawn in the sky need. Pure maths.

const RAD = Math.PI / 180;
const DAY_MS = 86400000;
const OBLIQUITY = RAD * 23.4397;

const toDays = (ms: number) => ms / DAY_MS - 0.5 + 2440588 - 2451545;

function moonCoords(d: number) {
  const L = RAD * (218.316 + 13.176396 * d);
  const M = RAD * (134.963 + 13.064993 * d);
  const F = RAD * (93.272 + 13.22935 * d);
  const l = L + RAD * 6.289 * Math.sin(M);
  const b = RAD * 5.128 * Math.sin(F);
  return {
    ra: Math.atan2(Math.sin(l) * Math.cos(OBLIQUITY) - Math.tan(b) * Math.sin(OBLIQUITY), Math.cos(l)),
    dec: Math.asin(Math.sin(b) * Math.cos(OBLIQUITY) + Math.cos(b) * Math.sin(OBLIQUITY) * Math.sin(l)),
  };
}

// Height of the moon above the horizon, in radians, with refraction.
export function moonAltitude(ms: number, lat: number, lon: number): number {
  const d = toDays(ms);
  const c = moonCoords(d);
  const H = RAD * (280.16 + 360.9856235 * d) + RAD * lon - c.ra;
  const phi = RAD * lat;
  let h = Math.asin(Math.sin(phi) * Math.sin(c.dec) + Math.cos(phi) * Math.cos(c.dec) * Math.cos(H));
  const hh = Math.max(0, h);
  h += 0.0002967 / Math.tan(hh + 0.00312536 / (hh + 0.08901179));
  return h;
}

export interface MoonTimes {
  rise: Date | null; // null: the moon does not rise on this calendar day
  set: Date | null;
}

// Moonrise and moonset within the local calendar day of `date`.
export function moonTimes(date: Date, lat: number, lon: number): MoonTimes {
  const t0 = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const hc = 0.133 * RAD;
  const alt = (hours: number) => moonAltitude(t0 + hours * 3600000, lat, lon) - hc;
  let h0 = alt(0);
  let rise: number | null = null;
  let set: number | null = null;
  // Fit a parabola through each two-hour stretch and take its roots.
  for (let i = 1; i <= 24; i += 2) {
    const h1 = alt(i);
    const h2 = alt(i + 1);
    const a = (h0 + h2) / 2 - h1;
    const b = (h2 - h0) / 2;
    const xe = -b / (2 * a);
    const ye = (a * xe + b) * xe + h1;
    const disc = b * b - 4 * a * h1;
    let roots = 0;
    let x1 = 0;
    let x2 = 0;
    if (disc >= 0) {
      const dx = Math.sqrt(disc) / (Math.abs(a) * 2);
      x1 = xe - dx;
      x2 = xe + dx;
      if (Math.abs(x1) <= 1) roots++;
      if (Math.abs(x2) <= 1) roots++;
      if (x1 < -1) x1 = x2;
    }
    if (roots === 1) {
      if (h0 < 0) rise = i + x1;
      else set = i + x1;
    } else if (roots === 2) {
      rise = i + (ye < 0 ? x2 : x1);
      set = i + (ye < 0 ? x1 : x2);
    }
    if (rise !== null && set !== null) break;
    h0 = h2;
  }
  const at = (h: number | null) => (h === null ? null : new Date(t0 + h * 3600000));
  return { rise: at(rise), set: at(set) };
}

// How far the moon is through its crossing of the sky right now: 0 at
// moonrise, 1 at moonset. null while it is below the horizon.
export function moonCrossing(nowMs: number, lat: number, lon: number): number | null {
  if (moonAltitude(nowMs, lat, lon) <= 0) return null;
  const STEP = 10 * 60000;
  let rise = nowMs;
  for (let i = 0; i < 100 && moonAltitude(rise, lat, lon) > 0; i++) rise -= STEP;
  let set = nowMs;
  for (let i = 0; i < 100 && moonAltitude(set, lat, lon) > 0; i++) set += STEP;
  return set > rise ? (nowMs - rise) / (set - rise) : null;
}
