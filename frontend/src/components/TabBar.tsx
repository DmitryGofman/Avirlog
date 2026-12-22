// The floating bar at the foot of the main screens: a dark pill, with a light
// one that slides to the open tab. It lies over the screens, so each leaves
// `useTabBarSpace()` clear at its foot.
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Path, Rect } from "react-native-svg";

import { GlassFill } from "@/src/components/Glass";
import { useTheme } from "@/src/context/ThemeContext";
import { darken } from "@/src/lib/customTheme";
import { hapticTick } from "@/src/lib/haptics";
import { inkOn, INK_LIGHT } from "@/src/lib/skins";
import { fonts } from "@/src/theme/theme";

const HEIGHT = 64;
const EDGE = 5;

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

export function TabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const { colors, skin, glass } = useTheme();
  const foot = useFoot();
  const reduced = useReducedMotion();
  const [width, setWidth] = useState(0);
  const item = Math.max(0, (width - 2 * EDGE) / state.routes.length);
  const at = useSharedValue(state.index);
  useEffect(() => {
    at.value = reduced ? state.index : withSpring(state.index, { damping: 17, stiffness: 210, mass: 0.7 });
  }, [state.index, reduced, at]);
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: at.value * item }] }));

  // Dark on every theme: deeper than a dark page, the ink of a light one.
  const night = inkOn(colors.surface) === INK_LIGHT;
  const ground = night ? darken(colors.surface, 0.42) : darken(colors.onSurface, 0.12);
  const light = night ? "#F3F5F7" : colors.surface;

  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.bar,
        { bottom: foot, backgroundColor: glass ? "transparent" : ground, borderColor: night && !glass ? "rgba(255,255,255,0.1)" : "transparent" },
      ]}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width - 2)}
    >
      {glass && <GlassFill tint={ground} amount={0.55} dark radius={HEIGHT / 2} />}
      {width > 0 && <Animated.View style={[styles.pill, { width: item, backgroundColor: glass ? "rgba(255,255,255,0.24)" : light }, pill]} />}
      {state.routes.map((route, i) => {
        const on = i === state.index;
        const title = descriptors[route.key].options.title ?? route.name;
        const color = on ? (glass ? "#FFFFFF" : ground) : "#D5DAE2";
        return (
          <Pressable
            key={route.key}
            testID={`tab-${route.name}`}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={title}
            onPress={() => {
              const e = navigation.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
              if (on || e.defaultPrevented) return;
              hapticTick();
              navigation.navigate(route.name, route.params);
            }}
            onLongPress={() => navigation.emit({ type: "tabLongPress", target: route.key })}
            style={styles.item}
          >
            <Icon name={route.name} color={color} split={skin === "split"} />
            <Text numberOfLines={1} maxFontSizeMultiplier={1.15} style={[styles.label, { color }]}>
              {title}
            </Text>
          </Pressable>
        );
      })}
    </View>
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
  item: { flex: 1, alignItems: "center", justifyContent: "center", gap: 2 },
  label: { fontFamily: fonts.medium, fontSize: 12 },
});
