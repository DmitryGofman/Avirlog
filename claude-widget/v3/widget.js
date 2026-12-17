// AvirLog breath widget: tap the side that is open now. Two nostril pads (Left / Right) and a slim Both bar, in the classic AvirLog palette.
// The chart button turns medium and larger sizes to the history of the last 7 days.
// The table button shows every saved log as a table: date, time and side, newest first.
// 2 hours after the last log the header says "Time to check", as the AvirLog app's own widget does.
const P = (light, dark) => ({ light, dark });
const PAPER = P("#F7F7F5", "#1C1C1C"), INK = P("#1C1C1C", "#F7F7F5"), GRAY = P("#1C1C1CB3", "#F7F7F5B3"), MUTED = P("#1C1C1C9E", "#F7F7F58C");
const PAD_INK = "#1C1C1C";
const SIDES = {
  L: { name: "Left", nadi: "Ida", fill: "#95A599" },
  B: { name: "Both", nadi: "Sushumna", fill: "#A3A3A3" },
  R: { name: "Right", nadi: "Pingala", fill: "#C49382" },
};
const KEEP_DAYS = 40, PER_DAY = 60, TABLE_MAX = 40;
const CHECK_AFTER = 2 * 3600000;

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
const count = (n, one, many = one + "s") => n + " " + (+n === 1 ? one : many);
const midnights = (now, n = 3) => Array.from({ length: n }, (_, i) => { const d = new Date(now); return { at: new Date(d.getFullYear(), d.getMonth(), d.getDate() + i + 1).getTime() + 1000, state: {} }; });
const hourOf = (ms, tz) => Number(new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", hourCycle: "h23" }).format(new Date(ms)));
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
const viewOf = ctx => (ctx.state.view ?? {})[ctx.family] ?? "log";
function lastLog(ctx) {
  const today = dayKey(ctx.now, ctx.timeZone);
  const keys = Object.keys(ctx.state.log).filter(k => k <= today && ctx.state.log[k].length).sort();
  if (!keys.length) return null;
  const list = ctx.state.log[keys[keys.length - 1]];
  return list[list.length - 1];
}
// Every saved log, newest first.
const allLogs = ctx => Object.keys(ctx.state.log).sort().flatMap(k => ctx.state.log[k]).sort((a, b) => b[1] - a[1]);
const clock = (ctx, ms) => formatOf(ctx.locale, ctx.units.hours === 12
  ? { hour: "numeric", minute: "2-digit", hour12: true, timeZone: ctx.timeZone }
  : { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: ctx.timeZone }).format(new Date(ms));
const dateOf = (ctx, ms) => formatOf(ctx.locale, { weekday: "short", day: "numeric", month: "short", timeZone: ctx.timeZone }).format(new Date(ms));
function when(ctx, ms) {
  const d = dayOf(ms, ctx.timeZone) - dayOf(ctx.now, ctx.timeZone);
  if (d === 0) return clock(ctx, ms);
  if (d === -1) return "Yesterday " + clock(ctx, ms);
  return formatOf(ctx.locale, { weekday: "short", timeZone: ctx.timeZone }).format(new Date(ms)) + " " + clock(ctx, ms);
}
function pastDays(ctx, n) {
  return Array.from({ length: n }, (_, i) => {
    const ms = ctx.now - (n - 1 - i) * DAY;
    return { label: formatOf(ctx.locale, { weekday: "short", timeZone: ctx.timeZone }).format(new Date(ms)), list: ctx.state.log[dayKey(ms, ctx.timeZone)] ?? [], strong: i === n - 1 };
  });
}

// Statistics
function percents(n) {   // whole shares that add up to 100
  const total = n.L + n.B + n.R, out = { L: 0, B: 0, R: 0 };
  if (!total) return out;
  const raw = ["L", "B", "R"].map(s => [s, n[s] * 100 / total]);
  let used = 0;
  for (const [s, v] of raw) { out[s] = Math.floor(v); used += out[s]; }
  raw.sort((a, b) => (b[1] - Math.floor(b[1])) - (a[1] - Math.floor(a[1]))).slice(0, 100 - used).forEach(([s]) => out[s]++);
  return out;
}
function switchGap(days) {   // the median time between 2 changes of side, within a day
  const gaps = [];
  for (const d of days) {
    let side = null, changed = null;
    for (const [s, ms] of d.list) {
      if (side && s !== side) { if (changed != null) gaps.push(ms - changed); changed = ms; }
      side = s;
    }
  }
  if (!gaps.length) return null;
  gaps.sort((a, b) => a - b);
  return gaps[Math.floor(gaps.length / 2)];
}
const dur = ms => { const m = Math.max(1, Math.round(ms / 60000)), h = Math.floor(m / 60); return h ? h + "h" + (m % 60 ? " " + (m % 60) + "m" : "") : m + "m"; };
const PARTS = [["Morning", h => h >= 5 && h < 12], ["Afternoon", h => h >= 12 && h < 17], ["Evening", h => h >= 17 && h < 22], ["Night", h => h >= 22 || h < 5]];

// Parts
const logButton = (side, label) => Button({ action: "log", args: { side } }, label);
const pad = (side, n, big, o = {}) => logButton(side, VStack({ spacing: 2, ...FULL, background: SIDES[side].fill, cornerRadius: 16, ...o },
  Text(String(n), { font: big ? 34 : 20, weight: "bold", color: PAD_INK, contentTransition: "numericText", accentable: true }),
  Text(big ? SIDES[side].name + " · " + SIDES[side].nadi : SIDES[side].name, { font: 15, weight: "semibold", color: PAD_INK, lineLimit: 1 })));
const bar = (side, n, h, o = {}) => logButton(side, HStack({ spacing: 8, maxWidth: "infinity", height: h, background: SIDES[side].fill, cornerRadius: 12, ...o },
  Text(SIDES[side].name, { font: 15, weight: "semibold", color: PAD_INK, lineLimit: 1 }),
  Text(String(n), { font: 15, weight: "bold", color: PAD_INK, contentTransition: "numericText" })));
const iconButton = (icon, label, action, args, hidden = false) => Button({ action, args, hidden },
  Icon(icon, { label, font: 17, color: GRAY, width: 32, height: 32 }));
const tools = list => HStack({ spacing: 8 },
  iconButton("table", "Log table", "view", { to: "table" }),
  iconButton("chart-bar", "Breath history", "view", { to: "stats" }),
  iconButton("arrow-bend-up-left", "Undo last log", "undo", undefined, !list.length));
function beads(ctx, list, w) {
  const size = 20, max = Math.max(1, Math.floor((w + 6) / (size + 6))), shown = list.slice(-max);
  return HStack({ spacing: 6, ...LEFT }, Array.from({ length: max }, (_, i) => {
    const e = shown[i];
    return e ? ZStack({ width: size, height: size, label: SIDES[e[0]].name + " at " + clock(ctx, e[1]) }, Circle({ fill: SIDES[e[0]].fill }), Text(e[0], { font: 13, weight: "bold", color: PAD_INK }))
      : Circle({ fill: { color: INK, opacity: 0.15 }, width: size, height: size });
  }));
}
// 1 bar split by side, as long as the count.
const splitBar = (n, w, h, label) => { const total = n.L + n.B + n.R;
  return total ? HStack({ spacing: 0, width: w, height: h, clip: "capsule", label: label + ": left " + n.L + ", both " + n.B + ", right " + n.R }, ["L", "B", "R"].filter(s => n[s]).map(s => Rectangle({ fill: SIDES[s].fill, width: w * n[s] / total })))
    : Capsule({ fill: { color: INK, opacity: 0.15 }, width: w, height: h }); };
// Rows of a label, a split bar and a count.
const rows = (items, w, labelW) => VStack({ spacing: 6, ...LEFT }, items.map(it => HStack({ spacing: 8, height: 16 },
  t(it.label, 13, it.strong ? "semibold" : "regular", { width: labelW, frameAlign: "leading", color: it.strong ? INK : GRAY }),
  splitBar(tally(it.list), w - labelW - 44, 10, it.label),
  t(String(it.list.length), 13, "regular", { width: 20, frameAlign: "trailing", color: GRAY, monospacedDigit: true }))));

// The log table: 1 row per log, newest first. The host turns the pages.
function table(ctx, base) {
  const logs = allLogs(ctx), shown = logs.slice(0, TABLE_MAX);
  const close = iconButton("x", "Back to logging", "view", { to: "log" });
  if (!logs.length) return VStack({ ...base, align: "leading", spacing: 8 },
    HStack({ spacing: 8, height: 32 }, t("Log table", 17, "semibold", LEFT), close),
    VStack({ spacing: 8, ...FULL }, Icon("table", { font: 28, style: "duotone", color: INK, fill: "#95A599" }), second("Each tap is saved here with its time", 15, { lineLimit: 2, textAlign: "center" })));
  const avail = ctx.height - 72, n = Math.min(12, Math.max(2, Math.floor(avail / 36))), h = avail / n, twoLines = h >= 44;
  const dot = s => Circle({ fill: SIDES[s].fill, width: 12, height: 12 });
  const row = ([s, ms]) => twoLines
    ? VStack({ align: "leading", spacing: 2, height: h, ...LEFT },
        HStack({ spacing: 8 }, dot(s), t(SIDES[s].name, 15, "semibold", LEFT)),
        second(dateOf(ctx, ms) + " · " + clock(ctx, ms), 13, LEFT))
    : HStack({ spacing: 8, height: h, ...LEFT },
        second(dateOf(ctx, ms), 15, { width: 112, frameAlign: "leading" }),
        t(clock(ctx, ms), 15, "regular", { width: 72, frameAlign: "leading", monospacedDigit: true }),
        dot(s), t(SIDES[s].name, 15, "semibold", LEFT));
  return ZStack({ ...base, align: "topTrailing" },
    List({ id: "logtable", spacing: 0 },
      Header({ height: 32, padding: { trailing: 32 } },
        Text(count(logs.length, "log"), { font: 17, weight: "semibold", color: INK, lineLimit: 1, minScale: 0.8, maxWidth: "infinity", frameAlign: "leading" })),
      shown.map(row)),
    HStack({ height: 32 }, close));
}

function stats(ctx, base) {
  const f = ctx.family, w = ctx.width - 40, colW = f === "extraWide" ? (w - 32) / 2 : w;
  const days = pastDays(ctx, 7), all = days.flatMap(d => d.list), n = tally(all), pc = percents(n), gap = switchGap(days);
  const shell = { ...base, align: "leading" };
  // The close button takes the place of the chart button that opened this view.
  const header = HStack({ align: "top", spacing: 8, height: 32 },
    VStack({ align: "leading", spacing: 0, ...LEFT }, t("Last 7 days", f === "medium" ? 15 : 17, "semibold", LEFT)),
    second(count(all.length, "log"), 13, { fixedSize: true, height: 32 }),
    HStack({ spacing: 8 }, iconButton("x", "Back to logging", "view", { to: "log" }), Rectangle({ fill: "clear", width: 32, height: 32 })));
  if (!all.length) return VStack({ ...shell, spacing: 8 }, header,
    VStack({ spacing: 8, ...FULL }, Icon("chart-bar", { font: 28, style: "duotone", color: INK, fill: "#95A599" }), second("History starts with your first log", 15, { lineLimit: 2, textAlign: "center" })));
  const share = VStack({ spacing: 8, ...LEFT }, splitBar(n, colW, 12, "Last 7 days"),
    HStack({ spacing: 8 }, ["L", "B", "R"].map(s => VStack({ align: "leading", spacing: 0, maxWidth: "infinity" },
      second(SIDES[s].name, 13, LEFT), t(pc[s] + "%", 20, "bold", { ...LEFT, contentTransition: "numericText" })))));
  const fact = second(gap ? "Sides switch about every " + dur(gap) : "Switch time: — until 2 switches", 13, LEFT);
  if (f === "medium") return VStack({ ...shell, spacing: 6 }, header, share, fact);
  const byDay = rows(days, colW, 36);
  const byTime = VStack({ spacing: 8, ...LEFT }, second("By time of day", 13, LEFT),
    rows(PARTS.map(([label, test]) => ({ label, list: all.filter(([, ms]) => test(hourOf(ms, ctx.timeZone))) })), colW, 76));
  if (f === "extraWide") return HStack({ ...shell, align: "top", spacing: 32 },
    VStack({ align: "leading", spacing: 16, ...FULL }, header, share, fact, Spacer({ minLength: 0 })),
    VStack({ align: "leading", spacing: 16, ...FULL, padding: { top: 8 } }, byDay, byTime, Spacer({ minLength: 0 })));
  if (f === "extraLarge") return VStack({ ...shell, spacing: 16 }, header, share, byDay, byTime, fact, Spacer({ minLength: 0 }));
  return VStack({ ...shell, spacing: 16 }, header, share, byDay, fact, Spacer({ minLength: 0 }));
}

widget = {
  layout: 2,
  initialState: { log: {} },
  refreshMinutes: 720,
  timeline(ctx) {
    const last = lastLog(ctx), check = last ? last[1] + CHECK_AFTER : 0;
    return midnights(ctx.now).concat(check > ctx.now ? [{ at: check + 1000, state: {} }] : []).sort((a, b) => a.at - b.at);
  },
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
    view(ctx, args) { const to = args?.to === "stats" || args?.to === "table" ? args.to : "log"; ctx.state.view = { ...(ctx.state.view ?? {}), [ctx.family]: to }; },
  },
  leftOut: { small: ["undo", "view"] },
  render(ctx) {
    const f = ctx.family, list = todays(ctx), n = tally(list), last = lastLog(ctx), w = ctx.width - 40;
    const base = { ...root, design: "rounded", tint: "#95A599" };
    if (f !== "small" && viewOf(ctx) === "stats") return stats(ctx, base);
    if (f !== "small" && viewOf(ctx) === "table") return table(ctx, base);
    const side = last ? SIDES[last[0]].name : "First log";
    const meta = last ? when(ctx, last[1]) : "Which side is open?";
    // 2 hours with no log: the header line asks for a new check, in ink and semibold.
    const due = !!last && ctx.now - last[1] >= CHECK_AFTER;
    const cue = (s, font, o = {}) => due ? t(s, font, "semibold", o) : second(s, font, o);

    if (f === "small") {
      const d = last ? dayOf(last[1], ctx.timeZone) - dayOf(ctx.now, ctx.timeZone) : 0;
      const label = !last ? "Breath" : "Breath · " + (d === 0 ? clock(ctx, last[1]) : d === -1 ? "yesterday" : formatOf(ctx.locale, { weekday: "short", timeZone: ctx.timeZone }).format(new Date(last[1])));
      const key = s => logButton(s, Text(SIDES[s].name, { font: 15, weight: "semibold", color: PAD_INK, lineLimit: 1, maxWidth: "infinity", height: s === "B" ? 32 : 40, background: SIDES[s].fill, cornerRadius: 12 }));
      return VStack({ ...base, align: "leading", spacing: 0 },
        cue(due ? "Time to check" : label, 15, { minScale: 0.7, ...LEFT }),
        t(side, 17, "bold", { accentable: true, ...LEFT }),
        Spacer({ minLength: 8 }),
        VStack({ spacing: 8, margin: { horizontal: -4, bottom: -4 } },
          HStack({ spacing: 8 }, key("L"), key("R")),
          key("B")));
    }

    if (f === "medium") return VStack({ ...base, align: "leading", spacing: 8 },
      HStack({ align: "top", spacing: 8, height: 44 },
        VStack({ align: "leading", spacing: 0, ...LEFT },
          cue(!last ? "Breath" : due ? "Time to check" : "Last · " + meta, 15, { minScale: 0.8, ...LEFT }),
          t(side, 20, "bold", { accentable: true, ...LEFT })),
        tools(list)),
      HStack({ spacing: 8, maxHeight: "infinity", margin: { horizontal: -4, bottom: -4 } },
        pad("L", n.L, false), pad("B", n.B, false, { width: 64, maxWidth: 64 }), pad("R", n.R, false)));

    const head = HStack({ align: "top", spacing: 8 },
      VStack({ align: "leading", spacing: 2, ...LEFT },
        cue(!last ? "Breath" : due ? "Time to check" : "Last breath", 15),
        t(side, 34, "bold", { contentTransition: "numericText", accentable: true, ...LEFT }),
        last && dayOf(last[1], ctx.timeZone) === dayOf(ctx.now, ctx.timeZone)
          ? HStack({ spacing: 4, ...LEFT }, second(meta + " ·", 15, { fixedSize: true }), Text({ date: last[1], style: "relative", font: 15, color: GRAY, lineLimit: 1 }))
          : second(meta, 15, LEFT)),
      tools(list));
    const day = VStack({ spacing: 8, ...LEFT },
      HStack({ spacing: 8 }, second("Today", 13, LEFT), second(count(list.length, "log"), 13, { fixedSize: true })),
      beads(ctx, list, f === "extraWide" ? (w - 32) / 2 : w));
    const pads = (big) => VStack({ spacing: 8, maxHeight: "infinity", margin: { horizontal: -4, bottom: -4 } },
      HStack({ spacing: 8, maxHeight: "infinity" }, pad("L", n.L, big), pad("R", n.R, big)),
      bar("B", n.B, 40));
    const history = Object.keys(ctx.state.log).some(k => k < dayKey(ctx.now, ctx.timeZone) && ctx.state.log[k].length);

    if (f === "extraWide") return HStack({ ...base, align: "top", spacing: 32 },
      VStack({ align: "leading", spacing: 16, ...FULL }, head, day, history ? rows(pastDays(ctx, 7), (w - 32) / 2, 36) : null, Spacer({ minLength: 0 })),
      VStack({ spacing: 0, ...FULL, margin: { top: -4 } }, pads(true)));

    const weekBlock = f === "extraLarge" && history
      ? VStack({ align: "leading", spacing: 8, ...LEFT }, second("This week", 13, LEFT), rows(pastDays(ctx, 7), w, 36)) : null;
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
