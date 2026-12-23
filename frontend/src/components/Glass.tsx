// The glass finish. `GlassFill` goes behind a floating surface (the tab bar, a
// sheet): Apple's Liquid Glass on iOS 26, a blur elsewhere. `Glow` goes behind a
// page, so the see-through cards have some colour to show.
import { BlurView } from "expo-blur";
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from "expo-glass-effect";
import React from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";

import { useTheme } from "@/src/context/ThemeContext";

const LIQUID = isLiquidGlassAvailable() && isGlassEffectAPIAvailable();

/** `tint` is an opaque colour; `amount` is how much of it stays, 0..1. */
export function GlassFill({ tint, amount, dark, radius }: { tint: string; amount: number; dark: boolean; radius: number | { top: number } }) {
  const corners =
    typeof radius === "number" ? { borderRadius: radius } : { borderTopLeftRadius: radius.top, borderTopRightRadius: radius.top };
  const wash = tint + Math.round(amount * 255).toString(16).padStart(2, "0");
  if (LIQUID) {
    return (
      <GlassView
        pointerEvents="none"
        glassEffectStyle="regular"
        colorScheme={dark ? "dark" : "light"}
        tintColor={wash}
        style={[StyleSheet.absoluteFill, corners]}
      />
    );
  }
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, corners, { overflow: "hidden" }]}>
      <BlurView intensity={50} tint={dark ? "dark" : "light"} style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: wash }]} />
      <View style={[StyleSheet.absoluteFill, corners, { borderWidth: 1, borderColor: dark ? "#FFFFFF2E" : "#FFFFFFB3" }]} />
    </View>
  );
}

/**
 * A clear lens that lies over controls while they are held. Its glass is turned
 * on and off by style: fading a glass view with opacity stops it from drawing.
 */
export function GlassLens({ on, radius }: { on: boolean; radius: number }) {
  if (LIQUID) {
    return (
      <GlassView
        pointerEvents="none"
        glassEffectStyle={{ style: on ? "clear" : "none", animate: true, animationDuration: 0.2 }}
        colorScheme="dark"
        style={[StyleSheet.absoluteFill, { borderRadius: radius }]}
      />
    );
  }
  if (!on) return null;
  return (
    <View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        { borderRadius: radius, borderWidth: 1, borderColor: "#FFFFFF80", backgroundColor: "#FFFFFF14" },
      ]}
    />
  );
}

/** Soft light in the three side colours. Draws nothing unless glass is on. */
export function Glow() {
  const { colors, glass, mode } = useTheme();
  if (!glass) return null;
  const k = mode === "dark" ? 0.42 : 0.3;
  const spots = [
    ["glowL", "8%", "12%", "70%", colors.stateLeft, k],
    ["glowR", "100%", "52%", "70%", colors.stateRight, k * 0.85],
    ["glowB", "10%", "98%", "60%", colors.stateBoth, k * 0.55],
  ] as const;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%">
        <Defs>
          {spots.map(([id, cx, cy, r, c, o]) => (
            <RadialGradient key={id} id={id} cx={cx} cy={cy} r={r}>
              <Stop offset="0" stopColor={c} stopOpacity={o} />
              <Stop offset="1" stopColor={c} stopOpacity={0} />
            </RadialGradient>
          ))}
        </Defs>
        {spots.map(([id]) => (
          <Rect key={id} width="100%" height="100%" fill={`url(#${id})`} />
        ))}
      </Svg>
    </View>
  );
}
