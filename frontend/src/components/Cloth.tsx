// Makes flat banner art move like hanging cloth instead of a stiff board.
//
// The art is cut into thin horizontal strips. A slow wave travels DOWN the
// strips: each one drifts sideways a moment after the one above it, and by a
// little more, because cloth is held still at the rod and free at the hem. Two
// waves of different length and speed are added together so the motion never
// visibly repeats.
//
// The art itself is untouched — every strip shows the same picture through a
// different window.
import React, { useEffect, useMemo, useRef } from "react";
import { Animated, Easing, Platform, StyleSheet, View } from "react-native";

const STRIPS = 18;
// Room either side so a strip that drifts sideways is not cut off.
const GUTTER = 10;
const NATIVE = Platform.OS !== "web";

// One full sine cycle as interpolation stops, shifted by `lag` (0..1 of a
// cycle). The loop value runs 0 → 1 and the last stop equals the first, so the
// loop restarts without a jump.
// 33 stops keep each sine smooth (an 8-segment polyline shows slope kinks).
const N = 32;
export const STOPS = Array.from({ length: N + 1 }, (_, i) => i / N);
function sineStops(lag: number, amplitude: number): number[] {
  return STOPS.map((t) => Math.sin(2 * Math.PI * (t - lag)) * amplitude);
}

interface ClothProps {
  width: number;
  height: number;
  // Sideways drift at the hem, in px. The rod end does not move.
  amplitude?: number;
  // Start offset in ms so neighbouring banners are not in step.
  delay?: number;
  // 0 → 1 kick from a press: sends one stronger wave down the cloth.
  kick?: Animated.Value;
  // Drive this cloth from a wave made elsewhere (see useClothWave).
  wave?: ClothWave;
  children: React.ReactNode;
}

export interface ClothWave {
  slow: Animated.Value;
  fast: Animated.Value;
}

// The two looping values that drive a cloth. Use this when something else —
// the rolled-up end of a banner — has to move with the same cloth.
export function useClothWave(delay = 0): ClothWave {
  const slow = useRef(new Animated.Value(0)).current;
  const fast = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const run = (v: Animated.Value, duration: number) =>
      Animated.loop(
        Animated.timing(v, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: NATIVE }),
      );
    const a = run(slow, 5200);
    const b = run(fast, 3100);
    // Start part-way through the cycle rather than waiting: a delayed start
    // would leave the cloth frozen for a moment.
    slow.setValue(((delay % 5200) / 5200) % 1);
    fast.setValue(((delay % 3100) / 3100) % 1);
    a.start();
    b.start();
    return () => {
      a.stop();
      b.stop();
    };
  }, [slow, fast, delay]);
  return useMemo(() => ({ slow, fast }), [slow, fast]);
}

// Sideways drift of the cloth at `at` (0 = the rod, 1 = the hem).
export function clothOffset(wave: ClothWave, at: number, amplitude: number) {
  // Eased so the top third barely moves: cloth is held at the rod.
  const amp = amplitude * Math.pow(Math.min(1, Math.max(0, at)), 1.5);
  // The long wave fits about one cycle on the cloth, the short one two.
  return Animated.add(
    wave.slow.interpolate({ inputRange: STOPS, outputRange: sineStops(at * 0.9, amp * 0.7) }),
    wave.fast.interpolate({ inputRange: STOPS, outputRange: sineStops(at * 1.9, amp * 0.3) }),
  );
}

export function Cloth({ width, height, amplitude = 4.5, delay = 0, kick, wave, children }: ClothProps) {
  const own = useClothWave(delay);
  const { slow, fast } = wave ?? own;

  const strips = useMemo(() => {
    const stripH = height / STRIPS;
    return Array.from({ length: STRIPS }, (_, i) => {
      const at = i / (STRIPS - 1);
      const depth = Math.pow(at, 1.5);
      const amp = amplitude * depth;
      const x = clothOffset({ slow, fast }, at, amplitude);
      const kickX = kick
        ? kick.interpolate({
            // The kick reaches lower strips later and harder, then dies away.
            inputRange: [0, 0.1 + depth * 0.35, 0.3 + depth * 0.4, 0.55 + depth * 0.35, 1],
            outputRange: [0, amp * 2.4 + depth * 3, -(amp * 1.5 + depth * 2), amp * 0.6, 0],
            extrapolate: "clamp",
          })
        : null;
      return { top: i * stripH, stripH, x, kickX };
    });
  }, [height, amplitude, slow, fast, kick]);

  if (width <= 0 || height <= 0) return null;

  return (
    <View style={{ width, height }}>
      {strips.map((s, i) => (
        <View
          key={i}
          pointerEvents="none"
          // +0.6 overlaps the next strip so no hairline shows between them.
          style={[styles.window, { top: s.top, height: s.stripH + 0.6 }]}
        >
          <Animated.View
            style={{
              position: "absolute",
              left: GUTTER,
              top: -s.top,
              width,
              height,
              transform: s.kickX ? [{ translateX: s.x }, { translateX: s.kickX }] : [{ translateX: s.x }],
            }}
          >
            {children}
          </Animated.View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  window: { position: "absolute", left: -GUTTER, right: -GUTTER, overflow: "hidden" },
});
