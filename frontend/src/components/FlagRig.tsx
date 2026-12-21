// The Flags skin on the Log screen: three cloth flags on a rod, moving in the
// wind, drawn in one Skia canvas (see clothShader.ts).
//
// Tap: press a flag to log that side. Pull: draw one flag down and the other
// rolls up, always adding to 100%; then press Log. `free` parts them: each flag
// is pulled by itself, so a blocked nose can read 20% and 30%.
//
// Everything that moves is in the one canvas, roll included, and driven by
// shared values, so nothing can lag behind the cloth.
import {
  Canvas,
  ClipOp,
  FilterMode,
  Group,
  ImageShader,
  MipmapMode,
  PaintStyle,
  Rect,
  Shader,
  Skia,
  StrokeCap,
  StrokeJoin,
  TileMode,
  useTypeface,
} from "@shopify/react-native-skia";
import type { SkImage, SkTypeface } from "@shopify/react-native-skia";
import { useIsFocused } from "@react-navigation/native";
import React, { useEffect, useMemo, useState } from "react";
import { PixelRatio, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  SharedValue,
  useAnimatedStyle,
  useDerivedValue,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";

import { useSkyTint } from "@/src/components/LivingSky";
import { useTheme } from "@/src/context/ThemeContext";
import { useBlendDrag } from "@/src/hooks/use-blend-drag";
import { blendToState, sidesLog, type SidesLog } from "@/src/lib/blend";
import { CLOTH_MOTION, CLOTH_SKSL, FLAG_BOX, ROW, SWING } from "@/src/lib/clothShader";
import { mix, parseHex } from "@/src/lib/customTheme";
import { flagArt } from "@/src/lib/flagArt";
import { tintHex } from "@/src/lib/sky";
import type { ClothKind, Hue } from "@/src/lib/skins";
import { fonts, NostrilState, STATE_META } from "@/src/theme/theme";

const SIDES: NostrilState[] = ["left", "both", "right"];
const TOP = 7; // the flags hang from the middle of the rod
const MIN_OPEN = 28; // a sliver of cloth and its roll always show

// Compiled once and defensively: if it fails, or there is no Skia at all (web),
// the Log screen shows the simpler cloth instead of crashing.
let cached: ReturnType<typeof Skia.RuntimeEffect.Make> | undefined;
function effect() {
  if (cached === undefined) {
    try {
      cached = Skia.RuntimeEffect.Make(CLOTH_SKSL);
    } catch {
      cached = null;
    }
  }
  return cached;
}
export function flagRigAvailable(): boolean {
  return !!effect();
}

// The flag's picture, drawn once per cloth and colour.
function paintFlag(
  side: NostrilState,
  cloth: ClothKind,
  hue: Hue,
  semibold: SkTypeface | null,
  medium: SkTypeface | null,
  density: number,
): SkImage | null {
  const box = FLAG_BOX[side];
  const art = flagArt(side, cloth, hue);
  const surface = Skia.Surface.Make(Math.round(box.w * density), Math.round(box.h * density));
  if (!surface) return null;
  const canvas = surface.getCanvas();
  canvas.scale((box.w * density) / art.width, (box.h * density) / art.height);
  const outline = Skia.Path.MakeFromSVGString(art.outline);
  const v = Skia.Point;
  for (const p of art.paths) {
    const path = Skia.Path.MakeFromSVGString(p.d);
    if (!path) continue;
    canvas.save();
    if (p.clip && outline) canvas.clipPath(outline, ClipOp.Intersect, true);
    if (p.fill) {
      const paint = Skia.Paint();
      paint.setAntiAlias(true);
      if (p.fill === "cloth") {
        paint.setShader(Skia.Shader.MakeLinearGradient(v(0, 0), v(0, art.height), [Skia.Color(hue.top), Skia.Color(hue.hem)], null, TileMode.Clamp));
      } else if (p.fill === "sheen") {
        const [off, on] = [Skia.Color("rgba(255,255,255,0)"), Skia.Color("rgba(255,255,255,1)")];
        paint.setShader(
          Skia.Shader.MakeLinearGradient(v(0, 0), v(art.width, 0), [off, on, off, on, off], [0, 0.25, 0.5, 0.75, 1], TileMode.Clamp),
        );
      } else paint.setColor(Skia.Color(p.fill));
      paint.setAlphaf(p.opacity ?? 1);
      canvas.drawPath(path, paint);
    }
    if (p.stroke) {
      const paint = Skia.Paint();
      paint.setAntiAlias(true);
      paint.setStyle(PaintStyle.Stroke);
      paint.setStrokeWidth(p.width ?? 1);
      paint.setStrokeCap(StrokeCap.Round);
      paint.setStrokeJoin(StrokeJoin.Round);
      paint.setColor(Skia.Color(p.stroke));
      paint.setAlphaf(p.opacity ?? 1);
      if (p.dash) paint.setPathEffect(Skia.PathEffect.MakeDash(p.dash));
      canvas.drawPath(path, paint);
    }
    canvas.restore();
  }
  for (const t of art.texts) {
    const face = t.bold ? semibold : medium;
    if (!face) continue;
    const font = Skia.Font(face, t.size);
    const paint = Skia.Paint();
    paint.setAntiAlias(true);
    paint.setColor(Skia.Color(t.color));
    const width = font.getGlyphWidths(font.getGlyphIDs(t.text)).reduce((sum, w) => sum + w, 0);
    canvas.drawText(t.text, (art.width - width) / 2, t.y, paint, font);
  }
  surface.flush();
  return surface.makeImageSnapshot();
}

const rgb01 = (hex: string): number[] => (parseHex(hex) ?? [90, 90, 110]).map((c) => c / 255);

interface FlagProps {
  side: NostrilState;
  x: number;
  image: SkImage;
  back: number[];
  cloth: ClothKind;
  time: SharedValue<number>;
  gust: SharedValue<number>;
  tapAt: SharedValue<number>;
  touchX: SharedValue<number>;
  touchY: SharedValue<number>;
  glow: SharedValue<number>;
  open: SharedValue<number>; // 0..1
  fade: SharedValue<number>;
}

function Flag({ side, x, image, back, cloth, time, gust, tapAt, touchX, touchY, glow, open, fade }: FlagProps) {
  const { w, h } = FLAG_BOX[side];
  const texSize = [image.width(), image.height()];
  const phase = -0.75 * SIDES.indexOf(side);
  const { pace, sway } = CLOTH_MOTION[cloth];
  const uniforms = useDerivedValue(() => ({
    size: [w, h],
    texSize,
    touch: [touchX.value, touchY.value],
    time: time.value * pace,
    wind: gust.value * sway,
    phase,
    glow: glow.value,
    sinceTap: tapAt.value < 0 ? 9 : time.value - tapAt.value,
    // Fully down has no roll: push the edge past the hem.
    open: open.value > 0.997 ? h + 60 : Math.max(MIN_OPEN, h * open.value),
    fade: fade.value,
    back,
  }));
  return (
    <Group transform={[{ translateX: x }, { translateY: TOP }]}>
      <Rect x={-SWING.side} y={0} width={w + 2 * SWING.side} height={h + SWING.below}>
        <Shader source={effect()!} uniforms={uniforms}>
          <ImageShader image={image} fit="none" sampling={{ filter: FilterMode.Linear, mipmap: MipmapMode.None }} />
        </Shader>
      </Rect>
    </Group>
  );
}

function useFlagValues() {
  return {
    tapAt: useSharedValue(-1),
    touchX: useSharedValue(69),
    touchY: useSharedValue(200),
    glow: useSharedValue(1),
    open: useSharedValue(1),
    fade: useSharedValue(1),
  };
}

interface RigProps {
  pull: boolean;
  disabled?: boolean;
  onLog: (state: NostrilState) => void;
  onLogBlend: (rightPct: number) => void;
  /** Pull each flag by itself. */
  free?: boolean;
  onLogSides: (log: SidesLog) => void;
}

export function FlagRig({ pull, disabled, onLog, onLogBlend, free = false, onLogSides }: RigProps) {
  const { look, cloth } = useTheme();
  const tint = useSkyTint();
  const reduced = useReducedMotion();
  const focused = useIsFocused();
  const semibold = useTypeface(require("../../assets/fonts/Geist-SemiBold.ttf"));
  const medium = useTypeface(require("../../assets/fonts/Geist-Medium.ttf"));
  const [area, setArea] = useState({ w: 0, h: 0 });
  // Linked, the two always add up to 100; free, each keeps its own.
  const [right, setRight] = useState(50);
  const [sides, setSides] = useState({ left: 50, right: 50 });
  const leftPct = free ? sides.left : 100 - right;
  const rightPct = free ? sides.right : right;

  // Fit the row to the space: as wide as the screen, unless that is too tall.
  const scale = area.w && area.h ? Math.min(area.w / ROW, (area.h - 4) / (TOP + FLAG_BOX.left.h + 12), 1.35) : 0;
  const wide = scale ? area.w / scale : ROW; // the row's width in flag units
  const xs = { left: 0, both: wide / 2 - FLAG_BOX.both.w / 2, right: wide - FLAG_BOX.right.w };

  const density = Math.min(4, Math.max(2, PixelRatio.get() * (scale || 1)));
  const images = useMemo(() => {
    if (!scale) return null;
    const make = (s: NostrilState) => paintFlag(s, cloth, look.flags[s], semibold, medium, density);
    const [left, both, r] = [make("left"), make("both"), make("right")];
    return left && both && r ? { left, both, right: r } : null;
  }, [cloth, look, semibold, medium, density, scale]);

  // One clock for the wind, stopped while the screen is out of sight.
  const time = useSharedValue(2);
  const gust = useSharedValue(1);
  const clock = useFrameCallback((f) => {
    time.value += Math.min(0.05, (f.timeSincePreviousFrame ?? 16) / 1000);
    gust.value = 1 + 0.28 * Math.sin(time.value * 0.31) + 0.16 * Math.sin(time.value * 0.83 + 1);
  }, false);
  useEffect(() => {
    clock.setActive(focused && !reduced);
  }, [clock, focused, reduced]);

  const left = useFlagValues();
  const both = useFlagValues();
  const rightV = useFlagValues();
  const flags = { left, both, right: rightV };

  useEffect(() => {
    const spring = { damping: 22, stiffness: 190, mass: 0.7 };
    const to = (v: SharedValue<number>, x: number) => {
      v.value = reduced ? x : withSpring(x, spring);
    };
    to(left.open, pull ? leftPct / 100 : 1);
    to(rightV.open, pull ? rightPct / 100 : 1);
    to(both.open, pull ? 0 : 1);
    both.fade.value = withTiming(pull ? 0 : 1, { duration: reduced ? 0 : 260 });
  }, [pull, leftPct, rightPct, reduced, left, both, rightV]);

  const press = (side: NostrilState, x: number, y: number) => {
    const f = flags[side];
    // A tap from VoiceOver has no position: start the ripple mid-flag.
    f.touchX.value = x > 0 ? x : FLAG_BOX[side].w / 2;
    f.touchY.value = y > 0 ? y : 200;
    if (!reduced) f.tapAt.value = time.value;
    for (const s of SIDES) {
      flags[s].glow.value = withSequence(withTiming(s === side ? 1.22 : 0.8, { duration: 160 }), withTiming(1, { duration: 1500 }));
    }
    onLog(side);
  };

  const leftDrag = useBlendDrag({ axis: "vertical", setValue: (v) => (free ? setSides((s) => ({ ...s, left: v })) : setRight(100 - v)), disabled, map: (f) => f * 100 });
  const rightDrag = useBlendDrag({ axis: "vertical", setValue: (v) => (free ? setSides((s) => ({ ...s, right: v })) : setRight(v)), disabled, map: (f) => f * 100 });

  const state = blendToState(right);
  const label = free
    ? `Log Left ${leftPct}%, Right ${rightPct}%`
    : state === "both" ? `Log Both, ${100 - right} / ${right}` : `Log ${STATE_META[state].label} ${Math.max(right, 100 - right)}%`;
  const backOf = (s: NostrilState) => rgb01(mix(look.flags[s].top, look.flags[s].hem, 0.35));

  return (
    <View style={styles.wrap}>
      <View style={styles.area} onLayout={(e) => setArea({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
        {scale > 0 && images && (
          // Wider than the row, so the outer flags can swing past its ends.
          <Canvas pointerEvents="none" style={{ position: "absolute", left: -24, right: -24, top: 0, height: area.h + 30 }}>
            <Group transform={[{ translateX: 24 }, { scale }]}>
              {SIDES.map((s) => (
                <Flag key={s} side={s} x={xs[s]} image={images[s]} back={backOf(s)} cloth={cloth} time={time} gust={gust} {...flags[s]} />
              ))}
            </Group>
          </Canvas>
        )}
        <View pointerEvents="none" style={[styles.rod, { backgroundColor: tintHex("#5C3D21", tint) }]} />
        <View pointerEvents="none" style={[styles.cap, { left: -8, backgroundColor: tintHex("#6E4A2A", tint) }]} />
        <View pointerEvents="none" style={[styles.cap, { right: -8, backgroundColor: tintHex("#6E4A2A", tint) }]} />

        {scale > 0 &&
          !pull &&
          SIDES.map((s) => (
            <Pressable
              key={s}
              testID={`quick-log-${s}-button`}
              accessibilityRole="button"
              accessibilityLabel={`Log ${STATE_META[s].label}. ${STATE_META[s].sub}`}
              disabled={disabled}
              onPress={(e) => press(s, e.nativeEvent.locationX / scale, e.nativeEvent.locationY / scale)}
              style={{
                position: "absolute",
                left: xs[s] * scale,
                top: TOP,
                width: FLAG_BOX[s].w * scale,
                height: FLAG_BOX[s].h * scale,
              }}
            />
          ))}

        {scale > 0 &&
          pull &&
          (["left", "right"] as const).map((s) => {
            const share = s === "left" ? leftPct : rightPct;
            const drag = s === "left" ? leftDrag : rightDrag;
            const w = FLAG_BOX[s].w * scale;
            return (
              <React.Fragment key={s}>
                <Share value={flags[s].open} text={`${share}%`} left={xs[s] * scale} width={w} height={FLAG_BOX[s].h * scale} scale={scale} />
                <View
                  ref={drag.ref}
                  {...drag.panHandlers}
                  testID={`flag-pull-${s}`}
                  accessible
                  accessibilityRole="adjustable"
                  accessibilityLabel={`${STATE_META[s].label} flag`}
                  accessibilityValue={{ min: 0, max: 100, now: share }}
                  accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
                  onAccessibilityAction={(e) => {
                    const next = Math.max(0, Math.min(100, share + (e.nativeEvent.actionName === "increment" ? 10 : -10)));
                    if (free) setSides((v) => ({ ...v, [s]: next }));
                    else setRight(s === "right" ? next : 100 - next);
                  }}
                  style={{ position: "absolute", left: xs[s] * scale - 8, top: TOP, width: w + 16, height: FLAG_BOX[s].h * scale }}
                />
              </React.Fragment>
            );
          })}
      </View>

      {pull && (
        <Pressable
          testID="blend-log-button"
          accessibilityRole="button"
          accessibilityLabel={label}
          disabled={disabled}
          onPress={() => (free ? onLogSides(sidesLog(leftPct, rightPct)) : onLogBlend(right))}
          style={({ pressed }) => [styles.log, { opacity: disabled ? 0.6 : pressed ? 0.85 : 1 }]}
        >
          <Text style={styles.logText}>{label}</Text>
        </Pressable>
      )}
    </View>
  );
}

// The flag's share, riding just under its roll.
function Share({
  value,
  text,
  left,
  width,
  height,
  scale,
}: {
  value: SharedValue<number>;
  text: string;
  left: number;
  width: number;
  height: number;
  scale: number;
}) {
  const style = useAnimatedStyle(() => ({
    transform: [
      { translateY: TOP + Math.min(height - 64 * scale, Math.max(MIN_OPEN * scale, height * value.value)) + 32 * scale },
    ],
  }));
  return (
    <Animated.Text pointerEvents="none" style={[styles.share, { left, width }, style]}>
      {text}
    </Animated.Text>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, gap: 12 },
  area: { flex: 1, minHeight: 300 },
  rod: { position: "absolute", top: 0, left: -4, right: -4, height: 9, borderRadius: 5 },
  cap: { position: "absolute", top: -4, width: 17, height: 17, borderRadius: 9 },
  share: {
    position: "absolute",
    top: 0,
    textAlign: "center",
    fontFamily: fonts.semibold,
    fontSize: 22,
    letterSpacing: -0.4,
    fontVariant: ["tabular-nums"],
    color: "#F6F8FC",
    textShadowColor: "rgba(4,6,14,0.8)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 6,
  },
  log: { height: 50, borderRadius: 25, alignItems: "center", justifyContent: "center", backgroundColor: "#F3F5F7" },
  logText: { fontFamily: fonts.semibold, fontSize: 16, color: "#2B303B" },
});
