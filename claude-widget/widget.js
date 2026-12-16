// AvirLog breath widget: tap the side that is open now. Two nostril pads (Left / Right) and a slim Both bar, in the classic AvirLog palette.
const P = (light, dark) => ({ light, dark });
const PAPER = P("#F7F7F5", "#1C1C1C"), INK = P("#1C1C1C", "#F7F7F5"), GRAY = P("#1C1C1CB3", "#F7F7F5B3"), MUTED = P("#1C1C1C9E", "#F7F7F58C");
const PAD_INK = "#1C1C1C";
const SIDES = {
  L: { name: "Left", nadi: "Ida", fill: "#95A599" },
  B: { name: "Both", nadi: "Sushumna", fill: "#A3A3A3" },
  R: { name: "Right", nadi: "Pingala", fill: "#C49382" },
};
const KEEP_DAYS = 40, PER_DAY = 60;

// from start.js, as they are
const DAY = 86400000;
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const dayOf = (when, zone) => {
  if (typeof when === "string" && /^\d{4}-\d{2}-\d{2}([T ][\d:.]+)?$/.test(when)) return dayAt(+when.slice(0, 4), +when.slice(5, 7), +when.slice(8, 10));
  if (typeof when === "number" && Math.abs(when) < 1e7) return when;
  const date = new Date(typeof when === "number" && when >= 1e9 && when < 4e9 ? when * 1000 : when ?? NaN), p = {};
  if (isNaN(date)) return NaN;
  for (const { type, value } of formatOf("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date)) p[type] = +value;
  return dayAt(p.year, p.month, p.day);
};
const midnights = (now, n = 3) => Array.from({ length: n }, (_, i) => { const d = new Date(now); return { at: new Date(d.getFullYear(), d.getMonth(), d.getDate() + i + 1).getTime() + 1000, state: {} }; });
const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const system = ({ ground = { light: "#FFFFFF", dark: "#1F1F1F" }, well = { light: "#F4F4F4", dark: "#2C2C2C" }, ink = { light: "#1A1A1A", dark: "#EFEFEF" }, gray = { light: "#1A1A1AB3", dark: "#EFEFEFB3" }, accent = ink, muted = { light: "#1A1A1A9E", dark: "#EFEFEF8C" } } = {}) => {
  const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: ink, lineLimit: 1, ...o });
  return { ground, well, ink, gray, accent, muted, t, second: (s, font = 15, o = {}) => t(s, font, "regular", { color: gray, ...o }),
    root: { containerBackground: { linear: [ground, ground] }, tint: accent, color: ink, lineGap: 3, padding: 4, ...FULL } }; };

const { t, second, root } = system({ ground: PAPER, ink: INK, gray: GRAY, muted: MUTED, accent: INK });
const LEFT = { maxWidth: "infinity", frameAlign: "leading" };

// The record: 1 list by day of [side, ms].
const dayKey = (ms, tz) => new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date(ms));
const todays = ctx => ctx.state.log[dayKey(ctx.now, ctx.timeZone)] ?? [];
const tally = list => { const n = { L: 0, B: 0, R: 0 }; for (const [s] of list) n[s]++; return n; };
function lastLog(ctx) {
  const today = dayKey(ctx.now, ctx.timeZone);
  const keys = Object.keys(ctx.state.log).filter(k => k <= today && ctx.state.log[k].length).sort();
  if (!keys.length) return null;
  const list = ctx.state.log[keys[keys.length - 1]];
  return list[list.length - 1];
}
const clock = (ctx, ms) => formatOf(ctx.locale, ctx.units.hours === 12
  ? { hour: "numeric", minute: "2-digit", hour12: true, timeZone: ctx.timeZone }
  : { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: ctx.timeZone }).format(new Date(ms));
function when(ctx, ms) {
  const d = dayOf(ms, ctx.timeZone) - dayOf(ctx.now, ctx.timeZone);
  if (d === 0) return clock(ctx, ms);
  if (d === -1) return "Yesterday " + clock(ctx, ms);
  return formatOf(ctx.locale, { weekday: "short", timeZone: ctx.timeZone }).format(new Date(ms)) + " " + clock(ctx, ms);
}
function pastDays(ctx, n) {
  return Array.from({ length: n }, (_, i) => {
    const ms = ctx.now - (n - 1 - i) * DAY;
    return { label: formatOf(ctx.locale, { weekday: "short", timeZone: ctx.timeZone }).format(new Date(ms)), list: ctx.state.log[dayKey(ms, ctx.timeZone)] ?? [], today: i === n - 1 };
  });
}

// Parts
const logButton = (side, label) => Button({ action: "log", args: { side } }, label);
// A tall pad: today's count over the side's name.
const pad = (side, n, big, o = {}) => logButton(side, VStack({ spacing: 2, ...FULL, background: SIDES[side].fill, cornerRadius: 16, ...o },
  Text(String(n), { font: big ? 34 : 20, weight: "bold", color: PAD_INK, contentTransition: "numericText", accentable: true }),
  Text(big ? SIDES[side].name + " · " + SIDES[side].nadi : SIDES[side].name, { font: 15, weight: "semibold", color: PAD_INK, lineLimit: 1 })));
// A bar: the name and today's count on 1 line.
const bar = (side, n, h, o = {}) => logButton(side, HStack({ spacing: 8, maxWidth: "infinity", height: h, background: SIDES[side].fill, cornerRadius: 12, ...o },
  Text(SIDES[side].name, { font: 15, weight: "semibold", color: PAD_INK, lineLimit: 1 }),
  Text(String(n), { font: 15, weight: "bold", color: PAD_INK, contentTransition: "numericText" })));
const undo = list => Button({ action: "undo", hidden: !list.length },
  Icon("arrow-bend-up-left", { label: "Undo last log", font: 17, color: GRAY, width: 32, height: 32, frameAlign: "topTrailing" }));
// Today's logs as beads, in order, each with its letter.
function beads(ctx, list, w) {
  const size = 20, max = Math.max(1, Math.floor((w + 6) / (size + 6))), shown = list.slice(-max);
  return HStack({ spacing: 6, ...LEFT }, Array.from({ length: max }, (_, i) => {
    const e = shown[i];
    return e ? ZStack({ width: size, height: size, label: SIDES[e[0]].name + " at " + clock(ctx, e[1]) }, Circle({ fill: SIDES[e[0]].fill }), Text(e[0], { font: 13, weight: "bold", color: PAD_INK }))
      : Circle({ fill: { color: INK, opacity: 0.15 }, width: size, height: size });
  }));
}
// Each day of the week as 1 bar, split by side.
function week(ctx, w) {
  return VStack({ spacing: 6, ...LEFT }, pastDays(ctx, 7).map(day => {
    const n = tally(day.list), total = day.list.length, bw = w - 44 - 28;
    const parts = ["L", "B", "R"].filter(s => n[s]).map(s => Rectangle({ fill: SIDES[s].fill, width: bw * n[s] / total }));
    return HStack({ spacing: 8, height: 16 },
      t(day.label, 13, day.today ? "semibold" : "regular", { width: 36, frameAlign: "leading", color: day.today ? INK : GRAY }),
      total ? HStack({ spacing: 0, width: bw, height: 10, clip: "capsule", label: day.label + ": left " + n.L + ", both " + n.B + ", right " + n.R }, parts)
        : Capsule({ fill: { color: INK, opacity: 0.15 }, width: bw, height: 10 }),
      t(String(total), 13, "regular", { width: 20, frameAlign: "trailing", color: GRAY, monospacedDigit: true }));
  }));
}

widget = {
  layout: 2,
  initialState: { log: {} },
  refreshMinutes: 720,
  timeline(ctx) { return midnights(ctx.now); },
  actions: {
    log(ctx, args) {
      const side = SIDES[args?.side] ? args.side : "B", key = dayKey(ctx.now, ctx.timeZone);
      const list = (ctx.state.log[key] ?? []).concat([[side, ctx.now]]).slice(-PER_DAY);
      ctx.state.log[key] = list;
      const oldest = dayKey(ctx.now - KEEP_DAYS * DAY, ctx.timeZone);
      for (const k of Object.keys(ctx.state.log)) if (k < oldest) delete ctx.state.log[k];
    },
    undo(ctx) {
      const key = dayKey(ctx.now, ctx.timeZone), list = ctx.state.log[key];
      if (list && list.length) ctx.state.log[key] = list.slice(0, -1);
    },
  },
  leftOut: { small: ["undo"] },
  render(ctx) {
    const f = ctx.family, list = todays(ctx), n = tally(list), last = lastLog(ctx), w = ctx.width - 40;
    const side = last ? SIDES[last[0]].name : "First log";
    const meta = last ? when(ctx, last[1]) : "Which side is open?";
    const base = { ...root, design: "rounded", tint: "#95A599" };

    if (f === "small") {
      const d = last ? dayOf(last[1], ctx.timeZone) - dayOf(ctx.now, ctx.timeZone) : 0;
      const label = !last ? "Breath" : "Breath · " + (d === 0 ? clock(ctx, last[1]) : d === -1 ? "yesterday" : formatOf(ctx.locale, { weekday: "short", timeZone: ctx.timeZone }).format(new Date(last[1])));
      const key = s => logButton(s, Text(SIDES[s].name, { font: 15, weight: "semibold", color: PAD_INK, lineLimit: 1, maxWidth: "infinity", height: s === "B" ? 32 : 40, background: SIDES[s].fill, cornerRadius: 12 }));
      return VStack({ ...base, align: "leading", spacing: 0 },
        second(label, 15, { minScale: 0.7, ...LEFT }),
        t(side, 17, "semibold", { accentable: true, ...LEFT }),
        Spacer({ minLength: 8 }),
        VStack({ spacing: 8, margin: { horizontal: -4, bottom: -4 } },
          HStack({ spacing: 8 }, key("L"), key("R")),
          key("B")));
    }

    if (f === "medium") return VStack({ ...base, align: "leading", spacing: 8 },
      HStack({ align: "top", spacing: 8, height: 44 },
        VStack({ align: "leading", spacing: 0, ...LEFT },
          second(last ? "Last breath · " + meta : "Breath", 15, { minScale: 0.8, ...LEFT }),
          t(side, 20, "bold", { accentable: true, ...LEFT })),
        undo(list)),
      HStack({ spacing: 8, maxHeight: "infinity", margin: { horizontal: -4, bottom: -4 } },
        pad("L", n.L, false), pad("B", n.B, false, { width: 64, maxWidth: 64 }), pad("R", n.R, false)));

    const head = HStack({ align: "top", spacing: 8 },
      VStack({ align: "leading", spacing: 2, ...LEFT },
        second(last ? "Last breath" : "Breath", 15),
        t(side, 34, "bold", { contentTransition: "numericText", accentable: true, ...LEFT }),
        last ? HStack({ spacing: 4, ...LEFT }, second(meta + " ·", 15, { fixedSize: true }), Text({ date: last[1], style: "relative", font: 15, color: GRAY, lineLimit: 1 }))
          : second(meta, 15, LEFT)),
      undo(list));
    const day = VStack({ spacing: 8, ...LEFT },
      HStack({ spacing: 8 }, second("Today", 13, LEFT), second(list.length === 1 ? "1 log" : list.length + " logs", 13, { fixedSize: true })),
      beads(ctx, list, f === "extraWide" ? (w - 32) / 2 : w));
    const pads = (big) => VStack({ spacing: 8, maxHeight: "infinity", margin: { horizontal: -4, bottom: -4 } },
      HStack({ spacing: 8, maxHeight: "infinity" }, pad("L", n.L, big), pad("R", n.R, big)),
      bar("B", n.B, 40));
    const history = Object.keys(ctx.state.log).some(k => k < dayKey(ctx.now, ctx.timeZone) && ctx.state.log[k].length);

    if (f === "extraWide") return HStack({ ...base, align: "top", spacing: 32 },
      VStack({ align: "leading", spacing: 16, ...FULL }, head, day, history ? week(ctx, (w - 32) / 2) : null, Spacer({ minLength: 0 })),
      VStack({ spacing: 0, ...FULL, margin: { top: -4 } }, pads(true)));

    const weekBlock = f === "extraLarge" && history
      ? VStack({ align: "leading", spacing: 8, ...LEFT }, second("This week", 13, LEFT), week(ctx, w)) : null;
    return VStack({ ...base, align: "leading", spacing: 16 }, head, day, weekBlock, pads(true));
  },
  extraWide: ctx => widget.render(ctx),
  lockScreen: {
    circular: ctx => { const last = lastLog(ctx); return VStack({ spacing: 0 },
      Text("Breath", { font: 13, color: "secondary", lineLimit: 1, minScale: 0.6 }),
      Text(last ? SIDES[last[0]].name : "—", { font: 17, weight: "bold", lineLimit: 1, minScale: 0.6 })); },
    rectangular: ctx => { const last = lastLog(ctx), n = tally(todays(ctx));
      return VStack({ align: "leading", spacing: 0, maxWidth: "infinity", frameAlign: "leading" },
        Text(last ? "Breath · " + SIDES[last[0]].name : "Breath", { font: 15, weight: "semibold", lineLimit: 1 }),
        Text(last ? when(ctx, last[1]) : "No log yet", { font: 15, lineLimit: 1, minScale: 0.6 }),
        Text("L " + n.L + " · B " + n.B + " · R " + n.R + " today", { font: 15, lineLimit: 1, minScale: 0.6, color: "secondary" })); },
    inline: ctx => { const last = lastLog(ctx); return Text(last ? "Breath " + SIDES[last[0]].name + " · " + clock(ctx, last[1]) : "Breath: no log yet"); },
  },
};
