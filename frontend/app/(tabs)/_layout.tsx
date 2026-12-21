import { Tabs } from "expo-router";
import { useReducedMotion } from "react-native-reanimated";
import React from "react";
import { ActivityIndicator } from "react-native";
import { TabBar } from "@/src/components/TabBar";
import { useAuth } from "@/src/context/AuthContext";
import { useTheme } from "@/src/context/ThemeContext";

const tabs = [
  ["log", "Log"],
  ["today", "Today"],
  ["insights", "Insights"],
  ["history", "History"],
  ["settings", "Settings"],
] as const;
export default function TabsLayout() {
  const reduced = useReducedMotion();
  const { loading } = useAuth();
  const { colors } = useTheme();
  if (loading) return <ActivityIndicator color={colors.brand} />;
  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{
        headerShown: false,
        animation: reduced ? "none" : "fade",
        transitionSpec: { animation: "timing", config: { duration: 170 } },
        sceneStyle: { backgroundColor: colors.surface },
      }}
    >
      {tabs.map(([name, title]) => (
        <Tabs.Screen key={name} name={name} options={{ title }} />
      ))}
    </Tabs>
  );
}
