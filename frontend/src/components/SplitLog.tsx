// The Split skin: the screen is two fields, moon-blue for Left and rust for
// Right, meeting at a slow wave. The side that is open now has more room.
//
// Tap: press a side, or the disc between them for Both.
// Pull: drag the disc; letting go logs that balance, 0 to 100. A row of
// ready-made splits sits below for an exact value in one tap.
//
// `free` adds a second direction: the same drag, up and down (sideways when
// stacked), sets how open the nose is overall, and the colour fills to there.
//
// Left and Right can also sit one above the other (`stacked`).
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, PanResponder, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import Svg, { Circle, Path } from "react-native-svg";

import { useTheme } from "@/src/context/ThemeContext";
import { sidesFrom, type SidesLog } from "@/src/lib/blend";
import { darken, lighten, mix } from "@/src/lib/customTheme";
import { hapticTick } from "@/src/lib/haptics";
import { INK_DARK, INK_LIGHT, inkOn } from "@/src/lib/skins";
import { edgeStops, restingShare, shareAt, WAVE, wavePath } from "@/src/lib/splitGeometry";
import { fonts, NostrilState } from "@/src/theme/theme";

const NATIVE = Platform.OS !== "web";
const DISC = 104;
const PRESETS = [100, 80, 60, 50, 40, 20, 0]; // Left's share

export function MoonMark({ color, size = 56 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 72 72" style={{ flexShrink: 0 }}>
      <Path d="M52 14a27 27 0 1 0 12 40a21 21 0 1 1 -12 -40Z" fill={color} />
    </Svg>
  );
}
export function SunMark({ color, size = 56 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 72 72" style={{ flexShrink: 0 }}>
      <Circle cx={36} cy={36} r={19} fill={color} />
      <Path
        d="M36 9v-5M36 68v-5M9 36h-5M68 36h-5M16.9 16.9l-3.5 -3.5M58.6 58.6l-3.5 -3.5M55.1 16.9l3.5 -3.5M13.4 58.6l3.5 -3.5"
        stroke={color}
        strokeWidth={5}
        strokeLinecap="round"
      />
    </Svg>
  );
}

interface Props {
  pull: boolean;
  stacked: boolean;
  /** The side logged last: it keeps the most room. */
  open: NostrilState | null;
  /** Height at the top taken by the date, times and heading. */
  headroom: number;
  onLog: (state: NostrilState) => void;
  onLogBlend: (rightPct: number) => void;
  onDragging?: (dragging: boolean) => void;
  free?: boolean;
  onLogSides: (log: SidesLog) => void;
}

export function SplitLog({ pull, stacked, open, headroom, onLog, onLogBlend, onDragging, free = false, onLogSides }: Props) {
  const { look } = useTheme();
  const reduced = useReducedMotion();
  const [box, setBox] = useState({ w: 0, h: 0 });
  const size = stacked ? box.h : box.w;
  const share = useRef(new Animated.Value(restingShare(open))).current;
  const flow = useRef(new Animated.Value(0)).current;
  const [pct, setPct] = useState(restingShare(open));
  const [dragging, setDragging] = useState(false);
  const [level, setLevel] = useState(50); // how open the more open side is
  const levelAt = useRef(new Animated.Value(50)).current;

  const glide = (to: number, bounce = 7) =>
    reduced
      ? share.setValue(to)
      : Animated.spring(share, { toValue: to, useNativeDriver: NATIVE, speed: 9, bounciness: bounce }).start();

  // Follow the last log, whoever made it: a tap here, a widget, or an undo. In
  // Pull the edge stays where it was let go.
  const held = useRef(false);
  useEffect(() => {
    if (held.current) {
      held.current = false;
      return;
    }
    const to = restingShare(open);
    setPct(to);
    glide(to);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, pull, stacked]);

  useEffect(() => {
    if (reduced) return;
    const loop = Animated.loop(
      Animated.timing(flow, { toValue: 1, duration: 16000, easing: Easing.linear, useNativeDriver: NATIVE }),
    );
    loop.start();
    return () => loop.stop();
  }, [flow, reduced]);

  const tap = (state: NostrilState) => {
    onLog(state);
    // A push toward the pressed side, then it settles.
    const rest = restingShare(state);
    setPct(rest);
    if (reduced) return share.setValue(rest);
    Animated.sequence([
      Animated.timing(share, {
        toValue: state === "left" ? 82 : state === "right" ? 18 : 50,
        duration: 260,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: NATIVE,
      }),
      Animated.spring(share, { toValue: rest, useNativeDriver: NATIVE, speed: 7, bounciness: 7 }),
    ]).start();
  };
  const logBlend = (left: number, open: number = level) => {
    held.current = true;
    setPct(left);
    glide(left, 4);
    if (free) onLogSides(sidesFrom(100 - left, open));
    else onLogBlend(100 - left);
    // If the state did not change there is no effect run to clear this.
    setTimeout(() => (held.current = false), 1500);
  };

  // Always the latest values inside the one PanResponder.
  // Pull keeps a row of ready-made splits at the foot of the field.
  // The disc's run across the edge, for `level`: from its 0 to its 100.
  const foot = pull ? 76 : 12;
  const run = stacked
    ? { from: DISC / 2 + 16, to: Math.max(DISC, box.w - DISC / 2 - 16) }
    : { from: Math.max(headroom + DISC, box.h - foot - DISC / 2 - 10), to: headroom + DISC / 2 };
  const latest = { size, stacked, pull, pct, logBlend, onDragging, free, level, run };
  const now = useRef(latest);
  now.current = latest;
  // A browser also sends the disc a press when a drag ends on it.
  const droppedAt = useRef(0);
  const grab = useRef({ from: 50, moved: false, at: 50, level: 50, fromLevel: 50 });
  const pan = useMemo(() => {
    const drop = (log: boolean) => {
      const g = grab.current;
      setDragging(false);
      now.current.onDragging?.(false);
      if (!g.moved) return;
      droppedAt.current = Date.now();
      if (log) now.current.logBlend(g.at, g.level);
      else {
        setPct(g.from);
        share.setValue(g.from);
        setLevel(g.fromLevel);
        levelAt.setValue(g.fromLevel);
      }
    };
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_e, s) => now.current.pull && (now.current.free ? Math.hypot(s.dx, s.dy) : Math.abs(now.current.stacked ? s.dy : s.dx)) > 5,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        share.stopAnimation();
        grab.current = { from: now.current.pct, moved: false, at: now.current.pct, level: now.current.level, fromLevel: now.current.level };
        setDragging(true);
        now.current.onDragging?.(true);
      },
      onPanResponderMove: (_e, s) => {
        const n = now.current;
        const g = grab.current;
        const start = (g.from / 100) * n.size;
        const pos = start + (n.stacked ? s.dy : s.dx);
        g.moved = true;
        share.setValue(Math.max(0, Math.min(100, (pos / Math.max(1, n.size)) * 100)));
        const at = shareAt(pos, n.size);
        if (at !== g.at) {
          g.at = at;
          setPct(at);
          hapticTick();
        }
        if (!n.free) return;
        const raw = g.fromLevel + ((n.stacked ? s.dx : s.dy) / (n.run.to - n.run.from)) * 100;
        const next = Math.max(0, Math.min(100, raw));
        levelAt.setValue(next);
        const step = Math.round(next / 5) * 5;
        if (step !== g.level) {
          g.level = step;
          setLevel(step);
          hapticTick();
        }
      },
      onPanResponderRelease: () => drop(true),
      onPanResponderTerminate: () => drop(false),
    });
  }, [share, levelAt]);

  const { left: blue, right: rust } = look.split;
  const [inkL, inkR] = [inkOn(blue), inkOn(rust)];
  const markL = inkL === INK_LIGHT ? lighten(blue, 0.86) : darken(blue, 0.7);
  const markR = inkR === INK_LIGHT ? mix(rust, "#FBEBCB", 0.9) : darken(rust, 0.7);
  const water = inkL === INK_LIGHT ? lighten(blue, 0.2) : darken(blue, 0.12);
  const flame = inkR === INK_LIGHT ? lighten(rust, 0.24) : darken(rust, 0.12);

  const stops = edgeStops(size);
  const edge = share.interpolate({ inputRange: stops.at, outputRange: stops.to, extrapolate: "clamp" });
  const period = 420;
  const across = stacked ? box.h : box.w;
  const along = stacked ? box.w : box.h;
  const waves = useMemo(
    () => (along && across ? wavePath(along, period, across + 60, stacked) : ""),
    [along, across, stacked],
  );

  // Each side's name sits in the middle of the room it has, and fades when
  // there is not enough of it.
  const need = stacked ? 74 : 104;
  const room = (left: boolean) => {
    const lo = stacked && left ? headroom : 0;
    const hi = stacked && !left ? foot : 0;
    const inRange = [0, 8, 92, 100];
    const k = (need - (stops.to[1] - lo)) / Math.max(1, stops.to[2] - stops.to[1]);
    const from = left ? 8 + 84 * k : 0;
    const kr = (stops.to[2] - (size - hi - need)) / Math.max(1, stops.to[2] - stops.to[1]);
    const till = left ? 100 : 92 - 84 * kr;
    // The centre is not linear where `need` takes over, so add that corner.
    const corner = left ? from : till;
    const at = [...inRange, corner].sort((a, b) => a - b).filter((v, i, a) => !i || v - a[i - 1] > 0.01);
    const edgeAt = (x: number) => {
      const i = x <= 8 ? 0 : x <= 92 ? 1 : 2;
      return stops.to[i] + ((x - inRange[i]) / (inRange[i + 1] - inRange[i])) * (stops.to[i + 1] - stops.to[i]);
    };
    const to = at.map((x) => {
      const s = left ? edgeAt(x) - lo : size - edgeAt(x) - hi;
      const half = Math.max(s, need) / 2;
      return left ? lo + half : size - hi - half;
    });
    const move = share.interpolate({ inputRange: at, outputRange: to, extrapolate: "clamp" });
    const fade = share.interpolate({
      inputRange: left ? [Math.max(0, from - 6), Math.max(0.01, from + 2)] : [Math.min(99.99, till - 2), Math.min(100, till + 6)],
      outputRange: left ? [0, 1] : [1, 0],
      extrapolate: "clamp",
    });
    return { move, fade };
  };

  const discAt = share.interpolate({
    inputRange: [0, 100],
    outputRange: [0, size],
    extrapolate: "clamp",
  });
  // The disc stays fully on the screen while the edge runs off it.
  const lo = (stacked ? headroom - 20 : 0) + DISC / 2 + 6;
  const hi = size - (stacked ? foot : 0) - DISC / 2 - 6;
  const discPos = size > 0 ? discAt.interpolate({ inputRange: [lo, Math.max(lo + 1, hi)], outputRange: [lo, Math.max(lo + 1, hi)], extrapolate: "clamp" }) : discAt;

  const each = sidesFrom(100 - pct, level);
  const crossAt = levelAt.interpolate({ inputRange: [0, 100], outputRange: [run.from, run.to], extrapolate: "clamp" });
  const parted = pull && free;
  // What is not filled goes quieter: toward white where the names are dark.
  const veil = inkL === INK_DARK && inkR === INK_DARK ? "rgba(255,255,255,0.42)" : inkL === inkR ? "rgba(8,12,20,0.42)" : "rgba(8,12,20,0.2)";

  const label = (side: "left" | "right") => {
    const isLeft = side === "left";
    const { move, fade } = room(isLeft);
    const ink = isLeft ? inkL : inkR;
    const value = free ? (isLeft ? each.left_open : each.right_open) : isLeft ? pct : 100 - pct;
    return (
      <Animated.View
        pointerEvents="none"
        style={
          stacked
            ? { position: "absolute", left: 24, right: 140, top: -36, height: 72, flexDirection: "row", alignItems: "center", gap: 14, opacity: fade, transform: [{ translateY: move }] }
            : { position: "absolute", left: -75, width: 150, top: headroom + 14, alignItems: "center", opacity: fade, transform: [{ translateX: move }] }
        }
      >
        {isLeft ? <MoonMark color={markL} size={stacked ? 46 : 64} /> : <SunMark color={markR} size={stacked ? 46 : 64} />}
        <View style={{ alignItems: stacked ? "flex-start" : "center", marginTop: stacked ? 0 : 12 }}>
          <Text style={[styles.name, { color: ink }]}>{isLeft ? "Left" : "Right"}</Text>
          {(stacked ? [isLeft ? "Ida · Calming" : "Pingala · Active"] : isLeft ? ["Ida", "Calming"] : ["Pingala", "Active"]).map((line) => (
            <Text key={line} numberOfLines={1} style={[styles.sub, { color: ink }]}>
              {line}
            </Text>
          ))}
          {pull && !stacked && <Text style={[styles.pct, { color: ink }]}>{value}%</Text>}
        </View>
        {pull && stacked && <Text style={[styles.pct, { color: ink, marginTop: 0, marginLeft: "auto", fontSize: 32 }]}>{value}%</Text>}
      </Animated.View>
    );
  };

  const slide = flow.interpolate({ inputRange: [0, 1], outputRange: [0, -period] });
  const ready = box.w > 0 && box.h > 0;
  // Where a press counts as Left or Right: the edge as it is at rest.
  const line = `${Math.max(12, Math.min(88, pct))}%` as const;

  return (
    <View
      style={[styles.field, { backgroundColor: blue }]}
      onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
    >
      {ready && (
        <>
          <Svg pointerEvents="none" width={box.w} height={box.h} style={StyleSheet.absoluteFill}>
            {[0, 38].map((dy) => (
              <Path
                key={dy}
                d={`M-20 ${(stacked ? headroom + (box.h - headroom) * 0.1 : box.h * 0.72) + dy}` + "q32 -24 64 0" + "t64 0".repeat(13)}
                stroke={water}
                strokeWidth={9}
                strokeLinecap="round"
                fill="none"
                opacity={stacked ? 0.55 : 1}
              />
            ))}
          </Svg>

          {/* Right's field slides over Left's; its edge flows along itself. */}
          <Animated.View
            pointerEvents="none"
            style={
              stacked
                ? { position: "absolute", left: 0, right: 0, top: -WAVE, height: box.h + 60, overflow: "hidden", transform: [{ translateY: edge }] }
                : { position: "absolute", top: 0, bottom: 0, left: -WAVE, width: box.w + 60, overflow: "hidden", transform: [{ translateX: edge }] }
            }
          >
            <Animated.View style={{ transform: stacked ? [{ translateX: slide }] : [{ translateY: slide }] }}>
              <Svg width={stacked ? along + period : across + 60} height={stacked ? across + 60 : along + period}>
                <Path d={waves} fill={rust} />
              </Svg>
            </Animated.View>
            <Svg
              width={box.w + 60}
              height={120}
              style={{ position: "absolute", left: 3 * WAVE, top: stacked ? 2 * WAVE + 24 : box.h * 0.7 }}
              opacity={stacked ? 0.55 : 1}
            >
              <Path
                d={"M6 98" + "l30 -72l30 60l30 -80l30 92".repeat(5)}
                stroke={flame}
                strokeWidth={9}
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
            </Svg>
          </Animated.View>

          {parted && (
            <Animated.View
              pointerEvents="none"
              style={
                stacked
                  ? { position: "absolute", top: 0, bottom: 0, left: 0, width: box.w, backgroundColor: veil, transform: [{ translateX: crossAt }] }
                  : { position: "absolute", left: 0, right: 0, top: -box.h, height: box.h, backgroundColor: veil, transform: [{ translateY: crossAt }] }
              }
            />
          )}

          {label("left")}
          {label("right")}

          <Pressable
            testID="quick-log-left-button"
            accessibilityRole="button"
            accessibilityLabel="Log Left. Ida, calming"
            onPress={() => (pull ? logBlend(100) : tap("left"))}
            style={stacked ? { position: "absolute", left: 0, right: 0, top: headroom, height: `${Math.max(1, Math.min(88, pct) - (headroom / box.h) * 100)}%` } : { position: "absolute", left: 0, top: headroom, bottom: foot, width: line }}
          />
          <Pressable
            testID="quick-log-right-button"
            accessibilityRole="button"
            accessibilityLabel="Log Right. Pingala, active"
            onPress={() => (pull ? logBlend(0) : tap("right"))}
            style={stacked ? { position: "absolute", left: 0, right: 0, top: line, bottom: foot } : { position: "absolute", left: line, right: 0, top: headroom, bottom: foot }}
          />

          <Animated.View
            {...pan.panHandlers}
            style={[
              styles.disc,
              parted
                ? {
                    left: -DISC / 2,
                    top: -DISC / 2,
                    transform: [{ translateX: stacked ? crossAt : discPos }, { translateY: stacked ? discPos : crossAt }, { scale: dragging ? 1.1 : 1 }],
                  }
                : stacked
                ? { right: 22, top: -DISC / 2, transform: [{ translateY: discPos }, { scale: dragging ? 1.1 : 1 }] }
                : { left: -DISC / 2, top: headroom + (box.h - headroom - foot) * 0.6 - DISC / 2, transform: [{ translateX: discPos }, { scale: dragging ? 1.1 : 1 }] },
            ]}
          >
            <Pressable
              testID="quick-log-both-button"
              accessibilityRole="button"
              accessibilityLabel={pull ? "Log Both, or drag to set a blend" : "Log Both. Sushumna, balanced"}
              onPress={() => {
                if (Date.now() - droppedAt.current < 400) return;
                if (pull) logBlend(50);
                else tap("both");
              }}
              style={({ pressed }) => [styles.discFace, { opacity: pressed ? 0.8 : 1 }]}
            >
              <Text style={styles.discText}>{dragging ? (free ? `${each.left_open} / ${each.right_open}` : `${pct} / ${100 - pct}`) : "Both"}</Text>
              {parted ? (
                <Svg width={34} height={34} viewBox="0 0 34 34" style={{ marginTop: 2 }}>
                  <Path d="M7 13l-4 4 4 4M27 13l4 4-4 4M13 7l4-4 4 4M13 27l4 4 4-4M4 17h26M17 4v26" stroke="#5B6776" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
                </Svg>
              ) : pull ? (
                <Svg width={44} height={14} viewBox="0 0 44 14" style={{ marginTop: stacked ? 14 : 4, transform: [{ rotate: stacked ? "90deg" : "0deg" }] }}>
                  <Path d="M8 2L3 7l5 5M36 2l5 5-5 5M4 7h36" stroke="#5B6776" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
                </Svg>
              ) : (
                <Text style={styles.discSub}>Sushumna</Text>
              )}
            </Pressable>
          </Animated.View>

          {pull && (
            <View style={styles.presets}>
              {PRESETS.map((l) => (
                <Pressable
                  key={l}
                  testID={`split-preset-${l}`}
                  accessibilityRole="button"
                  accessibilityLabel={l === 50 ? "Log Both, 50 / 50" : `Log ${l > 50 ? "Left" : "Right"} ${Math.max(l, 100 - l)}%`}
                  onPress={() => logBlend(l)}
                  style={({ pressed }) => [styles.preset, pressed && { backgroundColor: "rgba(255,255,255,0.2)" }]}
                >
                  <Text style={styles.presetText}>{Math.max(l, 100 - l)}</Text>
                </Pressable>
              ))}
            </View>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { flex: 1, overflow: "hidden" },
  name: { fontFamily: fonts.semibold, fontSize: 26, lineHeight: 31, letterSpacing: -0.4 },
  sub: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 19 },
  pct: { fontFamily: fonts.semibold, fontSize: 38, lineHeight: 44, letterSpacing: -1.2, marginTop: 10, fontVariant: ["tabular-nums"] },
  disc: {
    position: "absolute",
    width: DISC,
    height: DISC,
    borderRadius: DISC / 2,
    backgroundColor: "#FFFFFF",
    shadowColor: "#141923",
    shadowOpacity: 0.32,
    shadowRadius: 13,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  discFace: { flex: 1, borderRadius: DISC / 2, alignItems: "center", justifyContent: "center" },
  discText: { fontFamily: fonts.semibold, fontSize: 19, color: INK_DARK, fontVariant: ["tabular-nums"] },
  discSub: { fontFamily: fonts.medium, fontSize: 12.5, color: "#4A5563", marginTop: 1 },
  presets: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 14,
    height: 48,
    borderRadius: 24,
    overflow: "hidden",
    flexDirection: "row",
    backgroundColor: "rgba(18,23,32,0.62)",
  },
  preset: { flex: 1, alignItems: "center", justifyContent: "center" },
  presetText: { fontFamily: fonts.semibold, fontSize: 15, color: "#FFFFFF", fontVariant: ["tabular-nums"] },
});
