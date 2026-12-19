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
// loop restarts without a jump. 33 stops keep the piecewise-linear curve close
// enough to a real sine that its speed changes smoothly.
const STOP_COUNT = 33;
const STOPS = Array.from({ length: STOP_COUNT }, (_, i) => i / (STOP_COUNT - 1));
function sineStops(lag: number, amplitude: number): number[] {
  return STOPS.map((t) => Math.sin(2 * Math.PI * (t - lag)) * amplitude);
}

const SLOW_MS = 5200;
const FAST_MS = 3100;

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
  // Where in each cycle this cloth starts (0..1), so banners are not in step.
  slowPhase: number;
  fastPhase: number;
}

// The two looping values that drive a cloth. Use this when something else —
// the rolled-up end of a banner — has to move with the same cloth.
export function useClothWave(delay = 0): ClothWave {
  const slow = useRef(new Animated.Value(0)).current;
  const fast = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    // Both loops always run 0 → 1 from 0. Starting them part-way (setValue
    // before the loop) made the native driver restart every cycle from that
    // part-way value, so the cloth snapped sideways once per loop. The
    // per-banner offset is put into the sine itself instead (the phase below).
    const run = (v: Animated.Value, duration: number) =>
      Animated.loop(
        Animated.timing(v, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: NATIVE }),
      );
    slow.setValue(0);
    fast.setValue(0);
    const a = run(slow, SLOW_MS);
    const b = run(fast, FAST_MS);
    a.start();
    b.start();
    return () => {
      a.stop();
      b.stop();
    };
  }, [slow, fast]);
  const slowPhase = (delay % SLOW_MS) / SLOW_MS;
  const fastPhase = (delay % FAST_MS) / FAST_MS;
  return useMemo(() => ({ slow, fast, slowPhase, fastPhase }), [slow, fast, slowPhase, fastPhase]);
}

// Sideways drift of the cloth at `at` (0 = the rod, 1 = the hem).
export function clothOffset(wave: ClothWave, at: number, amplitude: number) {
  // Eased so the top third barely moves: cloth is held at the rod.
  const amp = amplitude * Math.pow(Math.min(1, Math.max(0, at)), 1.5);
  // The long wave fits about one cycle on the cloth, the short one two.
  return Animated.add(
    wave.slow.interpolate({ inputRange: STOPS, outputRange: sineStops(at * 0.9 - wave.slowPhase, amp * 0.7) }),
    wave.fast.interpolate({ inputRange: STOPS, outputRange: sineStops(at * 1.9 - wave.fastPhase, amp * 0.3) }),
  );
}

export function Cloth({ width, height, amplitude = 4.5, delay = 0, kick, wave, children }: ClothProps) {
  const own = useClothWave(delay);
  const w = wave ?? own;

  const strips = useMemo(() => {
    const stripH = height / STRIPS;
    return Array.from({ length: STRIPS }, (_, i) => {
      const at = i / (STRIPS - 1);
      const depth = Math.pow(at, 1.5);
      const amp = amplitude * depth;
      const x = clothOffset(w, at, amplitude);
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
  }, [height, amplitude, w, kick]);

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
