// Banner-skin blend logger (design "Option 01 · Tight Roll"), built on the REAL
// Living Banners flags — the same LeftBannerArt / RightBannerArt cloth as the
// tap buttons, unchanged and at a FIXED size. Each flag hangs from cloth loops
// over the rod and unrolls downward like a poster: its share is how far it has
// unrolled. The unrolled edge winds into a small firm cylinder that shows the
// cloth's PLAIN BACK (no front print — you don't see the sun/moon on a rolled-up
// flag), shaded as a lit roll with wound seams, and it narrows into the flag's
// pointed hem at full unroll. Pull one down to open that side; the other rolls
// back up, so they always sum to 100%. Used when Advanced logging is on.
import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";

import Svg, { Defs, Ellipse, Line, LinearGradient as SvgGradient, Path, Rect, Stop } from "react-native-svg";

import { Cloth, clothOffset, useClothWave } from "@/src/components/Cloth";
import { useSkyTint } from "@/src/components/LivingSky";
import { tintHex } from "@/src/lib/sky";
import { LeftBannerArt, RightBannerArt } from "@/src/components/BannerButtons";
import { useTheme } from "@/src/context/ThemeContext";
import { darken, lighten, parseHex } from "@/src/lib/customTheme";
import { SkiaBannerRoll } from "@/src/components/SkiaBannerRoll";
import { useBlendDrag } from "@/src/hooks/use-blend-drag";
import { blendToState } from "@/src/lib/blend";
import { fonts, radius, spacing, STATE_META } from "@/src/theme/theme";

// Fixed flag geometry — the cloth never changes size, it only unrolls. The box
// matches the art's 146×404 aspect so the full flag fills it at 100%.
const FLAG_W = 128;
const FLAG_H = 352;
const MIN_REVEAL = 28; // always show at least a small roll + a sliver of cloth

// The cloth art (viewBox 146×404) fits height-first, so 1 art unit = FLAG_H/404
// on screen. The banner body is full width down to artY 360, then tapers to a
// point at artY 396 — that pointed hem surfaces as the flag fully unrolls.
const ART_SCALE = FLAG_H / 404;
const BODY_HALF = 69 * ART_SCALE; // half-width of the straight body, on screen
const TAPER_TOP = 360; // artY where the triangle hem begins
const TAPER_TIP = 396; // artY of the point

// The rolled part shows the PLAIN BACK of the cloth, shaded as a lit cylinder:
// dark rim → muted reverse → lit crown → reverse → dark rim, top to bottom.
const ROLL_COLORS = {
  left: ["#1F2247", "#363B6E", "#5F65A0", "#363B6E", "#1F2247"] as const,
  right: ["#3B1910", "#7C4938", "#B27E69", "#7C4938", "#3B1910"] as const,
};
// Same reverse colours as 0–1 RGB, for the GPU-shaded roll's shader uniform.
const ROLL_BACK_RGB = {
  left: [0.243, 0.263, 0.467] as const,
  right: [0.486, 0.286, 0.22] as const,
};
// Cloth-loop colour per flag (the tab that hangs it over the rod).
const LOOP_COLORS = { left: "#343970", right: "#7A3B2D" };
// Rendered x of the three tab positions (art x 26 / 73 / 120 × ART_SCALE).
const LOOP_X = [23, 64, 105];

// The same cylinder shading for a user-chosen cloth colour.
const rollOf = (c: string) =>
  [darken(c, 0.55), darken(c, 0.25), lighten(c, 0.18), darken(c, 0.25), darken(c, 0.55)] as const;
const rgbOf = (c: string): readonly [number, number, number] => {
  const [r, g, b] = parseHex(darken(c, 0.1)) ?? [90, 90, 110];
  return [r / 255, g / 255, b / 255];
};

// Sideways drift of the cloth at its hem, in px.
const CLOTH_AMP = 4;

// The rolled end of a banner, drawn precisely: a tight cylinder of the cloth's
// plain back, the hairline edges of the layers wound onto it, and at each end
// the spiral of those layers seen slightly side-on. `colors` is the cylinder
// shading top to bottom: rim, side, crown, side, rim.
function spiral(cx: number, cy: number, rx: number, ry: number, TURNS: number): string {
  let d = "";
  for (let k = 0; k <= 60; k++) {
    const t = k / 60;
    const ang = t * TURNS * 2 * Math.PI - Math.PI / 2;
    const rad = 1 - 0.86 * t;
    d += `${k ? "L" : "M"}${(cx + rx * rad * Math.cos(ang)).toFixed(2)} ${(cy + ry * rad * Math.sin(ang)).toFixed(2)} `;
  }
  return d;
}

let rollArtSeq = 0;
function RollArt({
  width,
  height,
  colors,
  wound,
  endsOnly,
}: {
  width: number;
  height: number;
  colors: readonly string[];
  // 0–1: how much of the cloth is on the roll. More cloth, more layers.
  wound: number;
  endsOnly?: boolean;
}) {
  const id = useRef(`roll${rollArtSeq++}`).current;
  const [rim, side, crown] = colors;
  const ry = height / 2;
  const rx = Math.max(1.6, ry * 0.36); // the end face, foreshortened
  const cy = ry;
  const x0 = rx + 0.5;
  const x1 = width - rx - 0.5;
  // Layer edges: evenly spaced around the cylinder, so they crowd toward the
  // rims on screen exactly as wound cloth does.
  const count = Math.round(2 + 4 * wound);
  const edges = Array.from({ length: count }, (_, k) => cy - ry * Math.cos((Math.PI * (k + 1)) / (count + 1)));
  const small = height < 11;
  return (
    <Svg width={width} height={height + 6} pointerEvents="none">
      {/* the soft shadow the roll throws below itself */}
      <Ellipse cx={width / 2} cy={height + 1.6} rx={Math.max(0, (x1 - x0) / 2)} ry={2.4} fill="#000000" opacity={0.26} />
      <Defs>
        <SvgGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={rim} />
          <Stop offset="0.14" stopColor={side} />
          <Stop offset="0.36" stopColor={crown} />
          <Stop offset="0.5" stopColor={side} />
          <Stop offset="0.82" stopColor={rim} />
          <Stop offset="1" stopColor="#000000" stopOpacity={0.9} />
        </SvgGradient>
      </Defs>
      {!endsOnly && (
        <>
          <Rect x={x0} y={0} width={Math.max(0, x1 - x0)} height={height} fill={`url(#${id})`} />
          {/* layer edges: a dark hairline with a lit one under it */}
          {edges.map((y, k) =>
            (
              <React.Fragment key={k}>
                <Line x1={x0} x2={x1} y1={y} y2={y} stroke="#000000" strokeOpacity={0.34} strokeWidth={0.6} />
                <Line x1={x0} x2={x1} y1={y + 0.7} y2={y + 0.7} stroke="#FFFFFF" strokeOpacity={0.13} strokeWidth={0.5} />
              </React.Fragment>
            ),
          )}
          {/* one tight highlight along the crown */}
          <Line
            x1={x0 + 3}
            x2={x1 - 3}
            y1={cy - ry * 0.52}
            y2={cy - ry * 0.52}
            stroke="#FFFFFF"
            strokeOpacity={0.32}
            strokeWidth={0.8}
            strokeLinecap="round"
          />
          {/* crisp rims */}
          <Line x1={x0} x2={x1} y1={0.3} y2={0.3} stroke="#000000" strokeOpacity={0.45} strokeWidth={0.6} />
          <Line x1={x0} x2={x1} y1={height - 0.3} y2={height - 0.3} stroke="#000000" strokeOpacity={0.6} strokeWidth={0.6} />
        </>
      )}
      {/* the wound ends */}
      {[x0, x1].map((cx, k) => (
        <React.Fragment key={k}>
          <Ellipse cx={cx} cy={cy} rx={rx} ry={ry - 0.3} fill={side} stroke={rim} strokeWidth={0.7} />
          {!small && (
            <Path d={spiral(cx, cy, rx - 0.6, ry - 1, 1.3 + 2.4 * wound)} stroke={crown} strokeOpacity={0.85} strokeWidth={0.55} fill="none" />
          )}
          <Ellipse cx={cx} cy={cy} rx={rx * 0.16} ry={ry * 0.16} fill={rim} />
        </React.Fragment>
      ))}
    </Svg>
  );
}

function BlendFlag({
  share,
  swayDelay,
  rollColors,
  backRgb,
  loopColor,
  realistic,
  drag,
  children,
}: {
  share: number;
  swayDelay: number;
  rollColors: readonly string[];
  backRgb: readonly [number, number, number];
  loopColor: string;
  // When on, the roll is drawn by the Skia cylinder shader instead of the
  // view-layer gradient pill.
  realistic: boolean;
  drag: ReturnType<typeof useBlendDrag>;
  children: React.ReactNode;
}) {
  const sway = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    // Wait once, then swing back and forth without stopping. Both halves ease
    // in and out so the turn at each end is gentle; a pause inside the loop or
    // an ease-out start would show as a stall and a jerk every cycle.
    const loop = Animated.sequence([
      Animated.delay(swayDelay),
      Animated.loop(
        Animated.sequence([
          Animated.timing(sway, { toValue: 1, duration: 2600, easing: Easing.inOut(Easing.sin), useNativeDriver: false }),
          Animated.timing(sway, { toValue: 0, duration: 3700, easing: Easing.inOut(Easing.sin), useNativeDriver: false }),
        ]),
      ),
    ]);
    loop.start();
    return () => loop.stop();
  }, [sway, swayDelay]);
  const rotate = sway.interpolate({ inputRange: [0, 1], outputRange: ["-0.5deg", "0.6deg"] });

  // The flat (unrolled) part grows from the pole downward; the rest of the cloth
  // is wound into a tight cylinder at the unrolled edge. At 100% the whole flag —
  // including its pointed hem — is showing and the roll is gone.
  const revealH = Math.max(MIN_REVEAL, (share / 100) * FLAG_H);
  const wave = useClothWave(swayDelay);
  const rollX = clothOffset(wave, revealH / FLAG_H, CLOTH_AMP);
  const rolledLen = FLAG_H - revealH;

  // The roll's WIDTH tracks the cloth width at the unrolled edge. In the straight
  // body it's full width; once the edge reaches the triangle hem the roll narrows
  // with the cloth, so the flag's real point surfaces at the end.
  const artY = revealH / ART_SCALE;
  const half =
    artY <= TAPER_TOP ? BODY_HALF : BODY_HALF * Math.max(0, (TAPER_TIP - artY) / (TAPER_TIP - TAPER_TOP));
  // The wound ends sit just proud of the cloth's edges.
  const rollW = half * 2 + 8;
  const rollLeft = FLAG_W / 2 - rollW / 2;

  // A tight roll whose thickness is the cloth wound onto it: thickest with the
  // banner rolled right up, thinning as it is pulled down until only a slim
  // core is left at the hem. (A spiral's radius grows with the square root of
  // the length wound on.) Never taller than it is wide near the tip.
  const wound = Math.min(1, rolledLen / FLAG_H);
  const r = 3.5 + 9.5 * Math.sqrt(wound);
  const rollH = Math.min(Math.round(r * 2), Math.round(rollW * 0.85));
  const showRoll = rolledLen > 2 && rollW > 8;
  const showPct = rollW >= 44;

  return (
    <View style={styles.slot}>
      <Animated.View style={{ width: FLAG_W, height: FLAG_H, transform: [{ rotate }] }}>
        {/* cloth loops that hang the banner over the rod, in its own colour */}
        {LOOP_X.map((x, i) => (
          <View key={i} style={[styles.loop, { left: x - 6.5, backgroundColor: loopColor }]} />
        ))}

        {/* the unrolled portion — full-size flag, clipped from the top down */}
        <View style={[styles.reveal, { height: revealH }]}>
          {/* same wave as the roll below, so the two never part */}
          <Cloth width={FLAG_W} height={FLAG_H} amplitude={CLOTH_AMP} wave={wave}>
            {children}
          </Cloth>
          {/* contact shadow where the cloth bends into the roll */}
          {showRoll && (
            <LinearGradient
              pointerEvents="none"
              colors={["rgba(0,0,0,0)", "rgba(0,0,0,0.30)"]}
              style={styles.contact}
            />
          )}
        </View>

        {/* GPU-shaded roll: a real per-pixel cylinder, with the cloth
            foreshortening into it and the hem taper falling out of the geometry. */}
        {/* The rolled end hangs from the cloth's free edge, so it drifts with
            that edge: same wave, read at the depth the cloth is unrolled to. */}
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { transform: [{ translateX: rollX }] }]}
        >
        {showRoll && realistic && (
          <>
            <SkiaBannerRoll
              width={FLAG_W}
              height={FLAG_H}
              flatH={revealH}
              radius={r}
              flagH={FLAG_H}
              artScale={ART_SCALE}
              bodyHalf={BODY_HALF}
              taperTop={TAPER_TOP}
              taperTip={TAPER_TIP}
              back={backRgb}
              layers={2 + 5 * wound}
            />
            <View style={{ position: "absolute", top: revealH, left: rollLeft }}>
              <RollArt width={rollW} height={rollH} colors={rollColors} wound={wound} endsOnly />
            </View>
          </>
        )}

        {/* the drawn roll, used where the GPU one is off or unavailable */}
        {showRoll && !realistic && (
          <View style={{ position: "absolute", top: revealH, left: rollLeft }}>
            <RollArt width={rollW} height={rollH} colors={rollColors} wound={wound} />
          </View>
        )}
        {showRoll && showPct && (
          <Text style={[styles.rollPct, styles.rollPctFloat, { top: revealH + rollH + 6 }]}>{share}%</Text>
        )}
        </Animated.View>
      </Animated.View>
      {/* full-height transparent drag surface so you can grab anywhere */}
      <View ref={drag.ref} {...drag.panHandlers} style={styles.hit} />
    </View>
  );
}

export function BannerBlend({
  disabled,
  onLog,
}: {
  disabled?: boolean;
  onLog: (rightPct: number) => void;
}) {
  const tint = useSkyTint();
  const [right, setRight] = useState(50);
  const left = 100 - right;

  // The roll is always the drawn one (RollArt). The GPU cylinder shader in
  // SkiaBannerRoll is kept in the codebase but switched off: on a phone its
  // canvas did not follow the banner while it moved, leaving the roll's body
  // behind its ends.
  const realistic = false;
  // Custom theme: the roll shows the back of the cloth in the chosen colour.
  const custom = useTheme().bannerColors;

  // Pull a banner DOWN to unroll it (more open on that side).
  const leftDrag = useBlendDrag({ axis: "vertical", setValue: setRight, disabled, map: (f) => (1 - f) * 100 });
  const rightDrag = useBlendDrag({ axis: "vertical", setValue: setRight, disabled, map: (f) => f * 100 });

  const state = blendToState(right);
  const meta = STATE_META[state];

  // The button reads the DOMINANT banner and its own share (matches the tall
  // flag), so the number always belongs to the banner you're looking at.
  const dominant = state === "left" ? left : state === "right" ? right : Math.max(left, right);
  const dotColor = state === "left" ? "#8FA28A" : state === "right" ? "#C29580" : "#D9D4C4";
  const logLabel = state === "both" ? `Log · ${meta.label} · ${left} / ${right}` : `Log · ${meta.label} ${dominant}%`;

  return (
    <View style={styles.wrap}>
      <View style={styles.rig}>
        <View style={[styles.rod, { backgroundColor: tintHex("#5C3D21", tint) }]} />
        <View style={[styles.rodCapL, { backgroundColor: tintHex("#6E4A2A", tint) }]} />
        <View style={[styles.rodCapR, { backgroundColor: tintHex("#6E4A2A", tint) }]} />
        <View style={styles.row}>
          <BlendFlag
            share={left}
            swayDelay={0}
            rollColors={custom ? rollOf(custom.left) : ROLL_COLORS.left}
            backRgb={custom ? rgbOf(custom.left) : ROLL_BACK_RGB.left}
            loopColor={custom ? darken(custom.left, 0.12) : LOOP_COLORS.left}
            realistic={realistic}
            drag={leftDrag}
          >
            <LeftBannerArt />
          </BlendFlag>
          <BlendFlag
            share={right}
            swayDelay={1300}
            rollColors={custom ? rollOf(custom.right) : ROLL_COLORS.right}
            backRgb={custom ? rgbOf(custom.right) : ROLL_BACK_RGB.right}
            loopColor={custom ? darken(custom.right, 0.12) : LOOP_COLORS.right}
            realistic={realistic}
            drag={rightDrag}
          >
            <RightBannerArt />
          </BlendFlag>
        </View>
      </View>

      <Text style={styles.hint}>Unroll a banner down the pole to open that side — they stay linked.</Text>

      <View
        testID="blend-log-button"
        onStartShouldSetResponder={() => true}
        onResponderRelease={() => !disabled && onLog(right)}
        style={[styles.logBtn, { opacity: disabled ? 0.6 : 1 }]}
      >
        <View style={[styles.logDot, { backgroundColor: dotColor }]} />
        <Text style={styles.logText}>{logLabel}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, gap: spacing.md, paddingBottom: spacing.sm },
  rig: { flex: 1, position: "relative", paddingTop: 8, minHeight: FLAG_H + 20 },
  rod: { position: "absolute", top: 8, left: 2, right: 2, height: 9, borderRadius: 5, backgroundColor: "#5C3D21", zIndex: 3 },
  rodCapL: { position: "absolute", top: 4, left: -2, width: 16, height: 16, borderRadius: 8, backgroundColor: "#6E4A2A", zIndex: 3 },
  rodCapR: { position: "absolute", top: 4, right: -2, width: 16, height: 16, borderRadius: 8, backgroundColor: "#6E4A2A", zIndex: 3 },
  row: { flex: 1, flexDirection: "row", justifyContent: "space-evenly", alignItems: "flex-start", paddingTop: 12, zIndex: 1 },
  slot: { width: FLAG_W, height: FLAG_H, position: "relative" },
  loop: {
    position: "absolute",
    top: -12,
    width: 13,
    height: 22,
    borderTopLeftRadius: 7,
    borderTopRightRadius: 7,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
  },
  reveal: { width: FLAG_W, overflow: "hidden", position: "absolute", top: 0, left: 0 },
  contact: { position: "absolute", left: 0, right: 0, bottom: 0, height: 14 },
  roll: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    shadowColor: "#000",
    shadowOpacity: 0.42,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  rollPctFloat: { position: "absolute", left: 0, right: 0, textAlign: "center" },
  rollSeam: { position: "absolute", left: "8%", right: "8%", height: 1, backgroundColor: "rgba(0,0,0,0.20)" },
  rollSpec: { position: "absolute", left: "12%", right: "12%", backgroundColor: "rgba(255,255,255,0.55)" },
  rollPct: {
    fontFamily: fonts.bold,
    fontSize: 12,
    color: "#F6F3FA",
    letterSpacing: 0.5,
    zIndex: 2,
    textShadowColor: "rgba(0,0,0,0.45)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  hit: { ...StyleSheet.absoluteFillObject },
  hint: {
    fontFamily: fonts.regular,
    fontSize: 12,
    textAlign: "center",
    color: "rgba(242,244,252,0.75)",
    textShadowColor: "rgba(4,6,14,0.8)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 6,
  },
  logBtn: {
    height: 54,
    borderRadius: radius.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    backgroundColor: "rgba(8,10,20,0.55)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.16)",
  },
  logDot: { width: 9, height: 9, borderRadius: 5 },
  logText: { fontFamily: fonts.semibold, fontSize: 16, color: "#F2F4FC" },
});
