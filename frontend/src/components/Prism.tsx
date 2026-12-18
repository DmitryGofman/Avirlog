import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
  withRepeat,
  cancelAnimation,
  Easing,
  useReducedMotion,
  FadeIn,
} from "react-native-reanimated";
import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Ellipse, Path } from "react-native-svg";
import { useTheme } from "@/src/context/ThemeContext";
import { fonts, NostrilState, STATE_META } from "@/src/theme/theme";

export function Prism({
  labels = false,
  disabled,
  onLog,
}: {
  labels?: boolean;
  disabled?: boolean;
  onLog?: (state: NostrilState) => void;
}) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const pressure = useSharedValue(0);
  const direction = useSharedValue(0);
  // A slow swell, about the pace of a resting breath, so the lenses feel alive
  // rather than printed.
  const breath = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    breath.value = withRepeat(withTiming(1, { duration: 5200, easing: Easing.inOut(Easing.sin) }), -1, true);
    return () => cancelAnimation(breath);
  }, [breath, reduced]);
  const movement = useAnimatedStyle(() => ({
    transform: [
      { scale: 1.02 + 0.03 * breath.value + 0.035 * pressure.value },
      { translateX: direction.value * pressure.value * 5 },
    ],
  }));
  const [{ width, height }, setSize] = useState({ width: 340, height: 320 });

  // The accessible buttons are rectangular, but a physical tap should follow
  // the exact silhouette of each ellipse, including its narrow tips.
  function tap(side: NostrilState, x: number, y: number) {
    if (!Number.isFinite(x) || !Number.isFinite(y) || (x === 0 && y === 0)) return onLog?.(side);
    const start = side === "left" ? 0 : side === "both" ? 0.375 : 0.625;
    const u = start + x / width;
    const radius = 0.625 * Math.sqrt(Math.max(0, 1 - ((2 * y) / height - 1) ** 2));
    const left = u <= radius,
      right = 1 - u <= radius;
    if (left || right) onLog?.(left && right ? "both" : left ? "left" : "right");
  }
  return (
    <View style={{ flex: 1, overflow: "hidden", borderRadius: 32 }} onLayout={(e) => setSize(e.nativeEvent.layout)}>
      <Animated.View
        entering={reduced ? undefined : FadeIn.duration(280)}
        style={[StyleSheet.absoluteFill, movement]}
      >
        <Svg
          pointerEvents="none"
          width="100%"
          height="100%"
          style={StyleSheet.absoluteFill}
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
        >
          <Ellipse cx={0} cy={50} rx={62.5} ry={50} fill={colors.stateLeft} />
          <Ellipse cx={100} cy={50} rx={62.5} ry={50} fill={colors.stateRight} />
          <Path d="M50 20 A62.5 50 0 0 1 50 80 A62.5 50 0 0 1 50 20Z" fill={colors.stateBoth} />
        </Svg>
      </Animated.View>
      {labels && (
        <View style={[StyleSheet.absoluteFill, { flexDirection: "row" }]}>
          {(["left", "both", "right"] as const).map((side) => {
            const meta = STATE_META[side];
            return (
              <Pressable
                key={side}
                testID={onLog ? `quick-log-${side}-button` : undefined}
                disabled={!onLog || disabled}
                accessibilityRole={onLog ? "button" : "text"}
                accessibilityLabel={meta.label}
                onPressIn={() => {
                  if (!reduced) {
                    direction.value = side === "left" ? 1 : side === "right" ? -1 : 0;
                    pressure.value = withTiming(1, { duration: 110 });
                  }
                }}
                onPressOut={() => {
                  pressure.value = withSpring(0, { damping: 16, stiffness: 200 });
                }}
                onPress={({ nativeEvent: e }) => {
                  // React Native Web forwards the browser click. Keyboard and
                  // assistive activation have no pointer coordinates.
                  const click = e as typeof e & { offsetX?: number; offsetY?: number; detail?: number };
                  if (click.detail === 0) return onLog?.(side);
                  tap(side, click.offsetX ?? e.locationX, click.offsetY ?? e.locationY);
                }}
                style={{ flex: side === "both" ? 2 : 3, alignItems: "center", justifyContent: "center" }}
              >
                {({ pressed }) => (
                  <Text
                    pointerEvents="none"
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    style={{
                      color: colors[meta.onColorKey],
                      fontFamily: fonts.semibold,
                      fontSize: width * 0.075,
                      letterSpacing: -0.4,
                      opacity: pressed ? 0.65 : 1,
                    }}
                  >
                    {meta.label}
                  </Text>
                )}
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}
