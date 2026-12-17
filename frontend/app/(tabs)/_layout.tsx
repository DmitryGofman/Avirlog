import { Feather } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import { useReducedMotion } from "react-native-reanimated";
import React from "react";
import { ActivityIndicator, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/src/context/AuthContext";
import { useTheme } from "@/src/context/ThemeContext";
import { fonts } from "@/src/theme/theme";

const tabs = [
  ["log", "Log", "circle"],
  ["today", "Today", "calendar"],
  ["insights", "Insights", "bar-chart-2"],
  ["history", "History", "clock"],
  ["settings", "Settings", "settings"],
] as const;
export default function TabsLayout() {
  const reduced = useReducedMotion();
  const { width } = useWindowDimensions();
  const { loading } = useAuth();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  if (loading) return <ActivityIndicator color={colors.brand} />;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        animation: reduced ? "none" : "fade",
        transitionSpec: { animation: "timing", config: { duration: 170 } },
        tabBarLabelPosition: "below-icon",
        tabBarActiveTintColor: colors.onSurface,
        tabBarInactiveTintColor: colors.onSurface,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.onSurface,
          borderTopWidth: 2,
          height: 68 + insets.bottom,
          paddingTop: 3,
          paddingBottom: Math.max(insets.bottom, 6),
          shadowOpacity: 0,
          elevation: 0,
        },
        tabBarLabelStyle: { fontFamily: fonts.bold, fontSize: width < 365 ? 12 : 14, letterSpacing: -0.5 },
        sceneStyle: { backgroundColor: colors.surface },
      }}
    >
      {tabs.map(([name, title, icon]) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{
            title,
            tabBarAccessibilityLabel: title,
            tabBarIcon: ({ focused, color }) =>
              focused ? (
                <View style={{ width: 25, height: 25, borderRadius: 13, backgroundColor: color }} />
              ) : (
                <Feather name={icon} size={25} color={color} />
              ),
          }}
        />
      ))}
    </Tabs>
  );
}
