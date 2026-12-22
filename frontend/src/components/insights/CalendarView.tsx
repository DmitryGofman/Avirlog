// The top of Insights: a calendar coloured by the side that was open, for a
// week, a month or a year. Touch a month to open it, a day to see its hours.
//
// It reads its own logs, a period at a time, so years of them stay readable:
// the year draws each colour as one path rather than hundreds of views.
import { Feather } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";

import { useLogsChanged } from "@/src/hooks/use-logs-changed";
import { useTheme } from "@/src/context/ThemeContext";
import { settle } from "@/src/lib/insightsStats";
import { api, todayStr } from "@/src/lib/api";
import {
  byDay,
  type CalendarLog,
  canStep,
  datesOf,
  type Day,
  hoursOf,
  leanDays,
  leanStep,
  monthCell,
  type Period,
  periodRange,
  stepPeriod,
} from "@/src/lib/calendarStats";
import { darken, mix } from "@/src/lib/customTheme";
import { hapticTick } from "@/src/lib/haptics";
import { INK_LIGHT, inkOn } from "@/src/lib/skins";
import { fonts } from "@/src/theme/theme";

const PERIODS: Period[] = ["week", "month", "year"];
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const noon = (date: string) => new Date(`${date}T12:00:00`);
const show = (date: string, o: Intl.DateTimeFormatOptions) => noon(date).toLocaleDateString(undefined, o);
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function rangeName(period: Period, start: string, end: string): string {
  if (period === "year") return start.slice(0, 4);
  if (period === "month") return show(start, { month: "long", year: "numeric" });
  return `${show(start, { day: "numeric", month: "short" })} – ${show(end, { day: "numeric", month: "short" })}`;
}

const sharesText = (d: Day) =>
  (["left", "both", "right"] as const)
    .filter((s) => d[s] || s !== "both")
    .map((s) => `${s} ${Math.round((d[s] / d.logs.length) * 100)}%`)
    .join(", ");

export function CalendarView({ refresh }: { refresh: number }) {
  const { colors, paperName, night } = useTheme();
  const [today, setToday] = useState(todayStr());
  const [period, setPeriod] = useState<Period>("month");
  const [anchor, setAnchor] = useState(today);
  const [picked, setPicked] = useState<string | null>(null);
  const [logs, setLogs] = useState<CalendarLog[]>([]);
  const [first, setFirst] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [width, setWidth] = useState(0);

  const { start, end } = periodRange(period, anchor);

  // The latest request wins: stepping quickly must not end on an older answer.
  const turn = useRef(0);
  const load = useCallback(async () => {
    const mine = ++turn.current;
    try {
      const data = await api<CalendarLog[]>(`/logs?start=${start}&end=${end}`);
      if (mine !== turn.current) return;
      setLogs(settle(data).logs);
      setFailed(false);
    } catch {
      if (mine === turn.current) setFailed(true);
    }
  }, [start, end]);

  useFocusEffect(
    useCallback(() => {
      // Past midnight, a calendar still on "today" moves on with it.
      const now = todayStr();
      setToday((was) => {
        if (was !== now) {
          setAnchor((a) => (a === was ? now : a));
          setPicked((p) => (p === was ? now : p));
        }
        return now;
      });
      load();
      api<{ date: string }[]>("/logs/dates")
        .then((d) => setFirst(d.reduce<string | null>((m, x) => (m === null || x.date < m ? x.date : m), null)))
        .catch(() => {});
    }, [load]),
  );
  useLogsChanged(load);
  useEffect(() => {
    if (refresh) load();
  }, [refresh, load]);

  const days = useMemo(() => {
    const all = byDay(logs);
    // While a new period loads, the old one's logs must not be counted in it.
    for (const d of [...all.keys()]) if (d < start || d > end) all.delete(d);
    return all;
  }, [logs, start, end]);
  const lean = useMemo(() => leanDays(days.values()), [days]);

  // Left to Right through an even middle. The original theme has its own five;
  // the others run between their two sides.
  const ramp = useMemo(() => {
    if (paperName === "Prism") {
      const own = ["#4F8AD0", "#8FB0D8", "#D8D4DC", "#E0A27F", "#D2693A"];
      return night ? own.map((c) => darken(c, 0.38)) : own;
    }
    const { stateLeft: l, stateRight: r, surface, onSurface } = colors;
    // An even day is a quiet grey, so that the leaning ones stand out.
    const even = mix(surface, onSurface, inkOn(surface) === INK_LIGHT ? 0.82 : 0.17);
    const five = [l, mix(l, even, 0.52), even, mix(even, r, 0.48), r];
    return night ? five.map((c) => darken(c, 0.38)) : five;
  }, [colors, paperName, night]);
  const fillOf = (d: Day | undefined) => (d ? ramp[leanStep(d.mean)] : null);

  const choose = (p: Period) => {
    if (p === period) return;
    hapticTick();
    // Going closer keeps the day in view; the year of a picked day, and so on.
    setAnchor(picked && picked >= start && picked <= end ? picked : anchor);
    setPeriod(p);
  };
  const step = (by: -1 | 1) => {
    hapticTick();
    const next = stepPeriod(period, anchor, by, today);
    setAnchor(next);
    setPicked(null);
  };
  const pick = (date: string) => {
    hapticTick();
    setPicked(date);
  };
  const openMonth = (month: number) => {
    hapticTick();
    const { end: last } = periodRange("month", `${start.slice(0, 4)}-${String(month).padStart(2, "0")}-01`);
    setAnchor(last > today ? today : last);
    setPicked(null);
    setPeriod("month");
  };

  // With no day touched yet, show the newest one that has logs.
  const inView = picked && picked >= start && picked <= end ? picked : null;
  const newest = useMemo(() => [...days.keys()].sort().pop() ?? null, [days]);
  const day = inView ?? newest;
  const detail = day ? days.get(day) : undefined;
  const hours = useMemo(() => hoursOf(detail), [detail]);
  // The day is drawn from 6:00, or from midnight when a day shown has logs before that.
  const early = (d: Day | undefined) => !!d?.logs.some((l) => l.local_hour < 6);
  const from = early(detail) || (period === "week" && [...days.values()].some(early)) ? 0 : 6;

  const head = !days.size
    ? "No logs here"
    : `${plural(lean.left, "left day")}, ${plural(lean.right, "right day")}`;
  const even = lean.even ? `${plural(lean.even, "even day")}. ` : "";
  const hint = failed
    ? "Could not load these logs. Pull down to try again."
    : even + (period === "year" ? "Touch a month to open it." : "Touch a day to see its hours.");

  return (
    <View testID="insights-calendar" style={styles.wrap} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <Periods value={period} onChange={choose} width={width} />

      <View style={styles.nav}>
        <Arrow name="chevron-left" label="Earlier" on={canStep(period, anchor, -1, today, first)} onPress={() => step(-1)} />
        <Text testID="calendar-range" style={[styles.range, { color: colors.onSurface }]}>
          {rangeName(period, start, end)}
        </Text>
        <Arrow name="chevron-right" label="Later" on={canStep(period, anchor, 1, today, first)} onPress={() => step(1)} />
      </View>

      <Text testID="calendar-head" accessibilityRole="header" style={[styles.head, { color: colors.onSurface }]}>
        {head}
      </Text>
      <Text style={[styles.hint, { color: colors.onSurfaceTertiary }]}>{hint}</Text>

      {width > 0 && period === "month" && (
        <Month start={start} end={end} today={today} days={days} width={width} picked={day} fillOf={fillOf} onPick={pick} />
      )}
      {width > 0 && period === "year" && (
        <Year year={start.slice(0, 4)} today={today} days={days} width={width} ramp={ramp} onOpen={openMonth} />
      )}
      {period === "week" &&
        datesOf(start, end).map((d) => {
          const on = d === day;
          return (
            <Pressable
              key={d}
              testID={`calendar-day-${d}`}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={sayDay(d, days.get(d))}
              onPress={() => pick(d)}
              style={styles.weekRow}
            >
              <Text style={[styles.weekDay, { color: on ? colors.onSurface : colors.onSurfaceTertiary }]}>
                {`${show(d, { weekday: "short" })} ${Number(d.slice(8))}`}
              </Text>
              <Hours hours={hoursOf(days.get(d)).slice(from)} ramp={ramp} height={44} outline={on} />
            </Pressable>
          );
        })}

      {day && (
        <View testID="calendar-detail" style={[styles.detail, { borderTopColor: colors.divider }]}>
          <View style={styles.detailLine}>
            <Text style={[styles.detailDay, { color: colors.onSurface }]}>
              {show(day, { weekday: "short", day: "numeric", month: "short" })}
            </Text>
            <Text style={[styles.counts, { color: colors.onSurfaceTertiary }]}>{detail ? sharesText(detail) : "No logs"}</Text>
          </View>
          <Hours hours={hours.slice(from)} ramp={ramp} height={32} />
          <HourTicks from={from} />
          <View style={styles.key} accessible accessibilityLabel="Colours run from Left to Right">
            <Text style={[styles.keyText, { color: colors.onSurfaceTertiary }]}>Left</Text>
            {ramp.map((c, i) => (
              <View key={i} style={[styles.keyStep, { backgroundColor: c }]} />
            ))}
            <Text style={[styles.keyText, { color: colors.onSurfaceTertiary }]}>Right</Text>
          </View>
          <Text style={[styles.note, { color: colors.onSurfaceTertiary }]}>
            Each log is carried on to the next one that day, for up to 6 hours.
          </Text>
        </View>
      )}
    </View>
  );
}

const sayDay = (date: string, d: Day | undefined) =>
  `${show(date, { weekday: "long", day: "numeric", month: "long" })}, ${d ? sharesText(d) : "no logs"}`;

function Arrow({ name, label, on, onPress }: { name: "chevron-left" | "chevron-right"; label: string; on: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      testID={`calendar-${label.toLowerCase()}`}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !on }}
      disabled={!on}
      onPress={onPress}
      style={[styles.arrow, { opacity: on ? 1 : 0.25 }]}
    >
      <Feather name={name} size={22} color={colors.onSurface} />
    </Pressable>
  );
}

function Periods({ value, onChange, width }: { value: Period; onChange: (p: Period) => void; width: number }) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const item = Math.max(0, (width - 8) / 3);
  const at = useSharedValue(PERIODS.indexOf(value));
  useEffect(() => {
    const to = PERIODS.indexOf(value);
    at.value = reduced ? to : withSpring(to, { damping: 20, stiffness: 230, mass: 0.7 });
  }, [value, reduced, at]);
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: at.value * item }] }));
  return (
    <View accessibilityRole="tablist" style={[styles.periods, { backgroundColor: colors.surfaceTertiary }]}>
      <Animated.View style={[styles.pill, { width: item, backgroundColor: colors.surfaceInverse }, pill]} />
      {PERIODS.map((p) => (
        <Pressable
          key={p}
          testID={`calendar-${p}`}
          accessibilityRole="tab"
          accessibilityState={{ selected: p === value }}
          onPress={() => onChange(p)}
          style={styles.period}
        >
          <Text style={[styles.periodText, { color: p === value ? colors.onSurfaceInverse : colors.onSurfaceSecondary }]}>
            {p[0].toUpperCase() + p.slice(1)}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const GAP = 3;

function Month({
  start,
  end,
  today,
  days,
  width,
  picked,
  fillOf,
  onPick,
}: {
  start: string;
  end: string;
  today: string;
  days: Map<string, Day>;
  width: number;
  picked: string | null;
  fillOf: (d: Day | undefined) => string | null;
  onPick: (date: string) => void;
}) {
  const { colors } = useTheme();
  const w = (width - 6 * GAP) / 7;
  const h = Math.min(58, Math.max(46, w * 1.1));
  const all = datesOf(start, end);
  return (
    <View>
      <View style={{ flexDirection: "row", gap: GAP, marginBottom: 6 }}>
        {WEEKDAYS.map((d) => (
          <Text key={d} style={[styles.weekday, { width: w, color: colors.onSurfaceTertiary }]}>
            {d}
          </Text>
        ))}
      </View>
      <View style={{ height: (monthCell(end).row + 1) * (h + GAP) }}>
        {all.map((d) => {
          const { col, row } = monthCell(d);
          const fill = fillOf(days.get(d));
          const on = d === picked;
          return (
            <Pressable
              key={d}
              testID={`calendar-day-${d}`}
              accessibilityRole="button"
              accessibilityLabel={sayDay(d, days.get(d))}
              accessibilityState={{ selected: on, disabled: d > today }}
              disabled={d > today}
              onPress={() => onPick(d)}
              style={[
                styles.cell,
                { left: col * (w + GAP), top: row * (h + GAP), width: w, height: h, backgroundColor: fill ?? "transparent" },
                on && { borderWidth: 2.5, borderColor: colors.onSurface },
              ]}
            >
              <Text
                style={[
                  styles.cellText,
                  // The outline must not push the number about.
                  { margin: on ? 3.5 : 6, color: fill ? inkOn(fill) : colors.onSurfaceTertiary, opacity: d > today ? 0.4 : 1 },
                ]}
              >
                {Number(d.slice(8))}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function Year({
  year,
  today,
  days,
  width,
  ramp,
  onOpen,
}: {
  year: string;
  today: string;
  days: Map<string, Day>;
  width: number;
  ramp: string[];
  onOpen: (month: number) => void;
}) {
  const { colors } = useTheme();
  const block = (width - 2 * 16) / 3;
  const step = block / 7;
  const cell = step - 1.5;
  const paths = useMemo(() => {
    const out = Array.from({ length: 12 }, () => ["", "", "", "", ""]);
    for (const [date, d] of days) {
      const { col, row } = monthCell(date);
      out[Number(date.slice(5, 7)) - 1][leanStep(d.mean)] +=
        `M${(col * step).toFixed(1)} ${(row * step).toFixed(1)}h${cell.toFixed(1)}v${cell.toFixed(1)}h${(-cell).toFixed(1)}Z`;
    }
    return out;
  }, [days, step, cell]);
  return (
    <View style={styles.year}>
      {paths.map((p, i) => {
        const key = `${year}-${String(i + 1).padStart(2, "0")}`;
        const future = `${key}-01` > today;
        const logged = p.some(Boolean);
        return (
          <Pressable
            key={key}
            testID={`calendar-month-${i + 1}`}
            accessibilityRole="button"
            accessibilityLabel={`${show(`${key}-01`, { month: "long" })}${logged ? "" : ", no logs"}`}
            disabled={future}
            onPress={() => onOpen(i + 1)}
            style={({ pressed }) => ({ width: block, opacity: future ? 0.4 : pressed ? 0.7 : 1 })}
          >
            <Text style={[styles.monthName, { color: colors.onSurfaceSecondary }]}>{show(`${key}-01`, { month: "short" })}</Text>
            <Svg width={block} height={step * 6}>
              {p.map((d, k) => (d ? <Path key={k} d={d} fill={ramp[k]} /> : null))}
              {!logged && <Path d={`M0 ${step * 0.5}H${block * 0.4}`} stroke={colors.divider} strokeWidth={2} />}
            </Svg>
          </Pressable>
        );
      })}
    </View>
  );
}

function Hours({ hours, ramp, height, outline }: { hours: (number | null)[]; ramp: string[]; height: number; outline?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.hours, { height, backgroundColor: colors.surfaceTertiary }]}>
      {hours.map((v, h) => (
        <View key={h} style={{ flex: 1, backgroundColor: v === null ? "transparent" : ramp[leanStep(v)] }} />
      ))}
      {outline && <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: 8, borderWidth: 2.5, borderColor: colors.onSurface }]} />}
    </View>
  );
}

function HourTicks({ from }: { from: number }) {
  const { colors } = useTheme();
  return (
    <View style={styles.ticks}>
      {[...(from ? [] : ["0:00"]), "6:00", "12:00", "18:00", "24:00"].map((t) => (
        <Text key={t} style={[styles.tick, { color: colors.onSurfaceTertiary }]}>
          {t}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: 28 },
  periods: { flexDirection: "row", height: 48, borderRadius: 24, padding: 4 },
  pill: { position: "absolute", left: 4, top: 4, bottom: 4, borderRadius: 20 },
  period: { flex: 1, alignItems: "center", justifyContent: "center" },
  periodText: { fontFamily: fonts.semibold, fontSize: 15 },
  nav: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 8, marginHorizontal: -10 },
  arrow: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  range: { fontFamily: fonts.semibold, fontSize: 16 },
  head: { fontFamily: fonts.semibold, fontSize: 22, lineHeight: 28, letterSpacing: -0.4, marginTop: 6 },
  hint: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, marginBottom: 16 },
  weekday: { fontFamily: fonts.medium, fontSize: 12, textAlign: "center" },
  cell: { position: "absolute", borderRadius: 4 },
  cellText: { fontFamily: fonts.semibold, fontSize: 14, fontVariant: ["tabular-nums"] },
  year: { flexDirection: "row", flexWrap: "wrap", columnGap: 16, rowGap: 14 },
  monthName: { fontFamily: fonts.medium, fontSize: 13, marginBottom: 5 },
  weekRow: { flexDirection: "row", alignItems: "center", minHeight: 52 },
  weekDay: { width: 64, fontFamily: fonts.medium, fontSize: 13 },
  hours: { flexGrow: 1, flexBasis: "auto", flexDirection: "row", gap: 1, borderRadius: 8, overflow: "hidden" },
  ticks: { flexDirection: "row", justifyContent: "space-between", marginTop: 4 },
  tick: { fontFamily: fonts.regular, fontSize: 12, fontVariant: ["tabular-nums"] },
  detail: { marginTop: 18, paddingTop: 14, borderTopWidth: 1 },
  detailLine: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", justifyContent: "space-between", columnGap: 12, marginBottom: 10 },
  detailDay: { fontFamily: fonts.semibold, fontSize: 17 },
  counts: { fontFamily: fonts.regular, fontSize: 14 },
  key: { flexDirection: "row", alignItems: "center", gap: 3, marginTop: 10 },
  keyText: { fontFamily: fonts.medium, fontSize: 13, marginHorizontal: 4 },
  keyStep: { width: 22, height: 12, borderRadius: 3 },
  note: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, marginTop: 8, marginLeft: 4 },
});
