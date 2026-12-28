// The floating bar at the foot of the main screens: a dark pill, with a light
// one that slides to the open tab. Hold the bar and that pill lifts into a lens
// that follows the finger; letting go opens the tab under it, as in Apple's own
// bar on iOS 26. It lies over the screens, so each leaves
// `useTabBarSpace()` clear at its foot.
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  type SharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Path, Rect } from "react-native-svg";

import { GlassFill, GlassLens } from "@/src/components/Glass";
import { useTheme } from "@/src/context/ThemeContext";
import { darken } from "@/src/lib/customTheme";
import { hapticTick } from "@/src/lib/haptics";
import { inkOn, INK_LIGHT } from "@/src/lib/skins";
import { fonts } from "@/src/theme/theme";

const HEIGHT = 64;
const EDGE = 5;
const HOLD_MS = 160;
const SETTLE = { damping: 17, stiffness: 210, mass: 0.7 };
// Stays under the finger, but catches up softly when the hold starts elsewhere.
const FOLLOW = { damping: 34, stiffness: 520, mass: 0.6 };

function useFoot() {
  const { bottom } = useSafeAreaInsets();
  return Math.max(bottom - 8, 14);
}
/** Room to leave at the foot of a screen under the bar. */
export function useTabBarSpace() {
  return HEIGHT + useFoot() + 14;
}

function Icon({ name, color, split }: { name: string; color: string; split: boolean }) {
  const p = { stroke: color, strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", fill: "none" } as const;
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24">
      {name === "log" &&
        (split ? (
          <>
            <Rect x={4} y={4} width={16} height={16} rx={4} {...p} />
            <Path d="M12 4c3 3.5 -3 5 0 8s-3 4.5 0 8" {...p} />
          </>
        ) : (
          <Path d="M4 4h16M6 4v14l3.5 2.5L13 18V4M16 4v12l2 2 2-2V4" {...p} />
        ))}
      {name === "today" && (
        <>
          <Rect x={4} y={5} width={16} height={15} rx={3} {...p} />
          <Path d="M4 10h16M9 3v4M15 3v4" {...p} />
        </>
      )}
      {name === "insights" && <Path d="M5 20v-7M12 20V5M19 20v-11" {...p} />}
      {name === "history" && (
        <>
          <Circle cx={12} cy={12} r={8.5} {...p} />
          <Path d="M12 7.5V12l3 2" {...p} />
        </>
      )}
      {name === "tips" && <Path d="M9.5 17.5h5M10.5 20.5h3M9.5 17.5c0-2-3.5-3.2-3.5-7.5a6 6 0 0 1 12 0c0 4.3-3.5 5.5-3.5 7.5" {...p} />}
      {name === "settings" && (
        <>
          <Path d="M4 7h10M18 7h2M4 17h2M10 17h10" {...p} />
          <Circle cx={16} cy={7} r={2} {...p} />
          <Circle cx={8} cy={17} r={2} {...p} />
        </>
      )}
    </Svg>
  );
}

/** A tab's icon and name, larger while the lens is over it. */
function Face({ i, at, lift, children }: { i: number; at: SharedValue<number>; lift: SharedValue<number>; children: React.ReactNode }) {
  const style = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + 0.14 * lift.value * interpolate(Math.abs(at.value - i), [0, 1], [1, 0], "clamp") }],
  }));
  return <Animated.View style={[styles.face, style]}>{children}</Animated.View>;
}

export function TabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const { colors, skin, glass } = useTheme();
  const foot = useFoot();
  const reduced = useReducedMotion();
  const [width, setWidth] = useState(0);
  const count = state.routes.length;
  const item = Math.max(0, (width - 2 * EDGE) / count);
  const at = useSharedValue(state.index);
  const lift = useSharedValue(0);
  const stretch = useSharedValue(0);
  const under = useSharedValue(state.index);
  // The tab under the lens while the bar is held; null when it is not.
  const [over, setOver] = useState<number | null>(null);
  const slid = useRef(false);

  useEffect(() => {
    at.value = reduced ? state.index : withSpring(state.index, SETTLE);
  }, [state.index, reduced, at]);

  const open = (i: number) => {
    const route = state.routes[i];
    const e = navigation.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
    if (i === state.index || e.defaultPrevented) return false;
    navigation.navigate(route.name, route.params);
    return true;
  };
  // The gestures are built once per layout, so they reach the current tab here.
  const latest = useRef({ open, index: state.index });
  useEffect(() => {
    latest.current = { open, index: state.index };
  });

  const slide = useMemo(() => {
    const cross = (i: number) => {
      setOver(i);
      hapticTick();
    };
    const drop = (i: number | null) => {
      setOver(null);
      const to = i !== null && i !== latest.current.index && latest.current.open(i) ? i : latest.current.index;
      at.value = reduced ? to : withSpring(to, SETTLE);
    };
    const touch = (sliding: boolean) => {
      slid.current = sliding;
    };
    const move = (x: number, speed: number, first: boolean) => {
      "worklet";
      const raw = (x - EDGE) / item - 0.5;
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
    return Gesture.Race(pan().activateAfterLongPress(HOLD_MS), pan().activeOffsetX([-10, 10]));
  }, [item, count, reduced, at, lift, stretch, under]);

  const pill = useAnimatedStyle(() => ({
    transform: [
      { translateX: at.value * item },
      { scaleX: 1 + 0.15 * lift.value + 0.08 * stretch.value },
      { scaleY: 1 + 0.17 * lift.value - 0.06 * stretch.value },
    ],
  }));
  const copy = useAnimatedStyle(() => ({ transform: [{ translateX: -at.value * item }] }));

  // Dark on every theme: deeper than a dark page, the ink of a light one.
  const night = inkOn(colors.surface) === INK_LIGHT;
  const ground = night ? darken(colors.surface, 0.42) : darken(colors.onSurface, 0.12);
  const light = night ? "#F3F5F7" : colors.surface;

  const titleOf = (route: (typeof state.routes)[number]) => descriptors[route.key].options.title ?? route.name;
  const face = (route: (typeof state.routes)[number], color: string) => (
    <>
      <Icon name={route.name} color={color} split={skin === "split"} />
      <Text numberOfLines={1} maxFontSizeMultiplier={1.15} style={[styles.label, { color }, item < 52 && { fontSize: 11 }]}>
        {titleOf(route)}
      </Text>
    </>
  );
  const shown = over ?? state.index;
  const held = over !== null;

  return (
    <GestureDetector gesture={slide}>
      <View
        testID="tab-bar"
        accessibilityRole="tablist"
        style={[
          styles.bar,
          { bottom: foot, backgroundColor: glass ? "transparent" : ground, borderColor: night && !glass ? "rgba(255,255,255,0.1)" : "transparent" },
        ]}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width - 2)}
      >
        {glass && <GlassFill tint={ground} amount={0.55} dark radius={HEIGHT / 2} />}
        {glass && width > 0 && <Animated.View style={[styles.pill, styles.haze, { width: item }, pill]} />}
        {state.routes.map((route, i) => {
          const on = i === shown;
          const title = titleOf(route);
          const color = on && glass ? "#FFFFFF" : "#D5DAE2";
          return (
            <Pressable
              key={route.key}
              testID={`tab-${route.name}`}
              accessibilityRole="tab"
              accessibilityState={{ selected: i === state.index }}
              accessibilityLabel={title}
              onPress={() => {
                // A browser also sends a press after a slide; a phone cancels it.
                if (Platform.OS === "web" && slid.current) return;
                if (open(i)) hapticTick();
              }}
              style={styles.item}
            >
              <Face i={i} at={at} lift={lift}>
                {face(route, color)}
              </Face>
            </Pressable>
          );
        })}
        {/* The plain pill carries the bar again in dark ink and shows the part it
            lies over, so an icon is readable even half way under its edge. */}
        {!glass && width > 0 && (
          <Animated.View
            pointerEvents="none"
            aria-hidden
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={[styles.pill, styles.clip, { width: item, backgroundColor: light }, pill]}
          >
            <Animated.View style={[styles.copy, { width: item * count }, copy]}>
              {state.routes.map((route) => (
                <View key={route.key} style={[styles.item, styles.face]}>
                  {face(route, ground)}
                </View>
              ))}
            </Animated.View>
          </Animated.View>
        )}
        {/* Over the icons, so real Liquid Glass bends them as it passes. */}
        {glass && width > 0 && (
          <Animated.View pointerEvents="none" style={[styles.pill, { width: item }, pill]}>
            <GlassLens on={held} radius={HEIGHT / 2} />
          </Animated.View>
        )}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: "absolute",
    left: 18,
    right: 18,
    maxWidth: 460,
    alignSelf: "center",
    height: HEIGHT,
    borderRadius: HEIGHT / 2,
    borderWidth: 1,
    padding: EDGE - 1,
    flexDirection: "row",
    shadowColor: "#0F1218",
    shadowOpacity: 0.36,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 9 },
    elevation: 10,
  },
  pill: { position: "absolute", left: EDGE - 1, top: EDGE - 1, bottom: EDGE - 1, borderRadius: HEIGHT / 2 },
  haze: { backgroundColor: "rgba(255,255,255,0.24)" },
  clip: { overflow: "hidden" },
  copy: { flexDirection: "row", height: "100%" },
  item: { flex: 1, alignItems: "center", justifyContent: "center" },
  face: { alignItems: "center", gap: 2 },
  label: { fontFamily: fonts.medium, fontSize: 12 },
});
