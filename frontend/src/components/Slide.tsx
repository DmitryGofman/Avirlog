// The sliding pill of the bottom bar, and of the switchers at the top of the
// screens. Tap a name, or hold and slide: the pill lifts into a lens (Liquid
// Glass when that look is on), follows the finger, and letting go opens what is
// under it, as in Apple's own bars on iOS 26.
import React, { ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { Platform, Pressable, StyleProp, StyleSheet, Text, TextStyle, View, ViewStyle } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  interpolate,
  interpolateColor,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  type SharedValue,
} from "react-native-reanimated";

import { GlassFill, GlassLens } from "@/src/components/Glass";
import { useTheme } from "@/src/context/ThemeContext";
import { hapticTick } from "@/src/lib/haptics";
import { inkOn, INK_LIGHT } from "@/src/lib/skins";
import { fonts } from "@/src/theme/theme";

const HOLD_MS = 160;
const SETTLE = { damping: 17, stiffness: 210, mass: 0.7 };
// Stays under the finger, but catches up softly when the hold starts elsewhere.
const FOLLOW = { damping: 34, stiffness: 520, mass: 0.6 };

/**
 * `item` is the width of one place, `edge` the room before the first.
 * `choose` opens a place and says whether it did. `inScroll` lets a page that
 * scrolls under the finger keep an up-and-down drag.
 */
export function useSlide({
  count,
  index,
  item,
  edge,
  choose,
  inScroll = false,
}: {
  count: number;
  index: number;
  item: number;
  edge: number;
  choose: (i: number) => boolean;
  inScroll?: boolean;
}) {
  const reduced = useReducedMotion();
  const at = useSharedValue(index);
  const lift = useSharedValue(0);
  const stretch = useSharedValue(0);
  const under = useSharedValue(index);
  // The place under the lens while the bar is held; null when it is not.
  const [over, setOver] = useState<number | null>(null);
  const slid = useRef(false);

  useEffect(() => {
    at.value = reduced ? index : withSpring(index, SETTLE);
  }, [index, reduced, at]);

  // The gestures are built once per layout, so they reach the current place here.
  const latest = useRef({ choose, index });
  useEffect(() => {
    latest.current = { choose, index };
  });

  const gesture = useMemo(() => {
    const cross = (i: number) => {
      setOver(i);
      hapticTick();
    };
    const drop = (i: number | null) => {
      setOver(null);
      const to = i !== null && i !== latest.current.index && latest.current.choose(i) ? i : latest.current.index;
      at.value = reduced ? to : withSpring(to, SETTLE);
    };
    const touch = (sliding: boolean) => {
      slid.current = sliding;
    };
    const move = (x: number, speed: number, first: boolean) => {
      "worklet";
      const raw = (x - edge) / item - 0.5;
      // A little give past the ends.
      const to = Math.min(count - 0.88, Math.max(-0.12, raw));
      at.value = reduced ? to : withSpring(to, FOLLOW);
      if (!reduced) stretch.value = withSpring(Math.min(1, Math.abs(speed) / 1400), FOLLOW);
      const i = Math.min(count - 1, Math.max(0, Math.round(raw)));
      if (first || i !== under.value) {
        runOnJS(cross)(i);
        under.value = i;
      }
    };
    const pan = () =>
      Gesture.Pan()
        .maxPointers(1)
        .enabled(item > 0)
        .onBegin(() => runOnJS(touch)(false))
        .onStart((e) => {
          runOnJS(touch)(true);
          lift.value = reduced ? 0 : withSpring(1, { damping: 15, stiffness: 260, mass: 0.6 });
          move(e.x, 0, true);
        })
        .onUpdate((e) => move(e.x, e.velocityX, false))
        .onEnd((_, done) => {
          lift.value = withSpring(0, SETTLE);
          stretch.value = withSpring(0, SETTLE);
          runOnJS(drop)(done ? under.value : null);
        });
    // Hold still, or start sliding straight away. A short tap stays a tap.
    const quick = pan().activeOffsetX([-10, 10]);
    return Gesture.Race(pan().activateAfterLongPress(HOLD_MS), inScroll ? quick.failOffsetY([-12, 12]) : quick);
  }, [item, count, edge, inScroll, reduced, at, lift, stretch, under]);

  // A lifted pill grows by about 10 points, however wide it is.
  const grow = item > 0 ? Math.min(0.15, 10 / item) : 0;
  const pill = useAnimatedStyle(() => ({
    transform: [
      { translateX: at.value * item },
      { scaleX: 1 + grow * (lift.value + 0.5 * stretch.value) },
      { scaleY: 1 + 0.17 * lift.value - 0.06 * stretch.value },
    ],
  }));
  /** For a copy of the places inside the pill: keeps them still as it moves. */
  const copy = useAnimatedStyle(() => ({ transform: [{ translateX: -at.value * item }] }));

  return {
    gesture,
    at,
    lift,
    pill,
    copy,
    /** The place that looks chosen now. */
    shown: over ?? index,
    held: over !== null,
    /** A browser also sends a press after a slide; a phone cancels it. */
    ignorePress: () => Platform.OS === "web" && slid.current,
  };
}

/** What stands in a place: larger while the lens is over it. */
export function Face({ i, at, lift, style, children }: { i: number; at: SharedValue<number>; lift: SharedValue<number>; style: StyleProp<ViewStyle>; children: ReactNode }) {
  const grow = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + 0.14 * lift.value * interpolate(Math.abs(at.value - i), [0, 1], [1, 0], "clamp") }],
  }));
  return <Animated.View style={[style, grow]}>{children}</Animated.View>;
}

export interface SlideItem<T> {
  value: T;
  label: string;
  testID: string;
  /** Said instead of the label. */
  says?: string;
  icon?: (color: string) => ReactNode;
  /** The pill's colour here, and the ink on it. */
  fill?: string;
  ink?: string;
}

/** A switcher for the top of a screen, with the bottom bar's sliding pill. */
export function SlideTabs<T extends string | boolean>({
  items,
  value,
  onChange,
  height = 52,
  edge = 4,
  scene = false,
  inScroll = false,
  style,
  textStyle,
}: {
  items: readonly SlideItem<T>[];
  value: T;
  onChange: (v: T) => void;
  height?: number;
  edge?: number;
  /** Lies over the Log screen's drawing rather than on a page. */
  scene?: boolean;
  inScroll?: boolean;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}) {
  const { colors, glass } = useTheme();
  const [width, setWidth] = useState(0);
  const count = items.length;
  const item = Math.max(0, (width - 2 * edge) / count);
  const index = Math.max(0, items.findIndex((x) => x.value === value));
  const choose = (i: number) => {
    if (i === index) return false;
    onChange(items[i].value);
    return true;
  };
  const { gesture, at, lift, pill, copy, shown, held, ignorePress } = useSlide({ count, index, item, edge, choose, inScroll });

  const night = scene || inkOn(colors.surface) === INK_LIGHT;
  const plainInk = scene ? "#FFFFFF" : colors.onSurface;
  const fills = items.map((x) => x.fill ?? (scene ? "#FFFFFF" : colors.surfaceInverse));
  const inks = items.map((x) => x.ink ?? (scene ? "#121720" : colors.onSurfaceInverse));
  // On glass the pill is a haze that shows the page, unless the place has a
  // colour of its own.
  const own = items.every((x) => x.fill);
  const haze = night ? "rgba(255,255,255,0.26)" : "rgba(255,255,255,0.75)";
  const stops = items.map((_, i) => i);
  const tint = useAnimatedStyle(() => ({ backgroundColor: own ? interpolateColor(at.value, stops, fills) : glass ? haze : fills[0] }));

  const face = (x: SlideItem<T>, color: string) => (
    <>
      {x.icon?.(color)}
      <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={[styles.text, textStyle, { color }]}>
        {x.label}
      </Text>
    </>
  );
  const round = { borderRadius: height / 2 };
  const place = [styles.pill, round, { left: edge, top: edge, bottom: edge, width: item }];

  return (
    <GestureDetector gesture={gesture}>
      <View
        accessibilityRole="tablist"
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        style={[
          styles.track,
          round,
          { height, padding: edge, backgroundColor: glass ? "transparent" : scene ? "rgba(18,23,32,0.5)" : colors.surfaceTertiary },
          style,
        ]}
      >
        {glass && <GlassFill tint={scene ? "#121720" : night ? "#121720" : "#FFFFFF"} amount={0.3} dark={night} radius={height / 2} />}
        {glass && width > 0 && <Animated.View style={[place, tint, pill]} />}
        {items.map((x, i) => (
          <Pressable
            key={x.testID}
            testID={x.testID}
            accessibilityRole="tab"
            accessibilityState={{ selected: i === index }}
            accessibilityLabel={x.says ?? x.label}
            hitSlop={height < 44 ? { top: 6, bottom: 6 } : undefined}
            onPress={() => {
              if (!ignorePress() && choose(i)) hapticTick();
            }}
            style={styles.item}
          >
            <Face i={i} at={at} lift={lift} style={styles.face}>
              {face(x, glass && own && i === shown ? inks[i] : plainInk)}
            </Face>
          </Pressable>
        ))}
        {/* The plain pill carries the names again in its own ink and shows the
            part it lies over, so a name is readable even half way under it. */}
        {!glass && width > 0 && (
          <Animated.View
            pointerEvents="none"
            aria-hidden
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={[place, styles.clip, tint, pill]}
          >
            <Animated.View style={[styles.copy, { width: item * count }, copy]}>
              {items.map((x, i) => (
                <View key={x.testID} style={[styles.item, styles.face]}>{face(x, inks[i])}</View>
              ))}
            </Animated.View>
          </Animated.View>
        )}
        {/* Over the names, so real Liquid Glass bends them as it passes. */}
        {glass && width > 0 && (
          <Animated.View pointerEvents="none" style={[place, pill]}>
            <GlassLens on={held} radius={height / 2} />
          </Animated.View>
        )}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: "row" },
  pill: { position: "absolute" },
  clip: { overflow: "hidden" },
  copy: { flexDirection: "row", height: "100%" },
  item: { flex: 1, alignItems: "center", justifyContent: "center" },
  face: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7 },
  text: { fontFamily: fonts.semibold, fontSize: 15 },
});
