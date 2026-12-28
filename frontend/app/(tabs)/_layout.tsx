import { Tabs } from "expo-router";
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
  ["tips", "Tips"],
  ["settings", "Settings"],
] as const;
export default function TabsLayout() {
  const { loading } = useAuth();
  const { colors } = useTheme();
  if (loading) return <ActivityIndicator color={colors.brand} />;
  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{
        headerShown: false,
        // No fade: it was a suspected cause of a blank Settings tab.
        animation: "none",
        sceneStyle: { backgroundColor: colors.surface },
      }}
    >
      {tabs.map(([name, title]) => (
        <Tabs.Screen key={name} name={name} options={{ title }} />
      ))}
    </Tabs>
  );
}
