// "Newest first / Oldest first", for the days and the logs in History: one choice, kept.
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import React, { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text } from "react-native";

import { useTheme } from "@/src/context/ThemeContext";
import { fonts, radius, spacing } from "@/src/theme/theme";
import { storage } from "@/src/utils/storage";

const KEY = "avirlog_history_newest_first";

export function useNewestFirst(): [boolean, () => void] {
  const [newestFirst, setNewestFirst] = useState(true);
  // Read on every visit: the other screen may have changed it.
  useFocusEffect(
    useCallback(() => {
      storage
        .getItem<boolean>(KEY, true)
        .then((v) => setNewestFirst(v !== false))
        .catch(() => {});
    }, []),
  );
  const toggle = () => {
    setNewestFirst(!newestFirst);
    storage.setItem(KEY, !newestFirst).catch(() => {});
  };
  return [newestFirst, toggle];
}

export function OrderToggle({ newestFirst, onPress, testID }: { newestFirst: boolean; onPress: () => void; testID: string }) {
  const { colors } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={newestFirst ? "Showing newest first. Tap for oldest first." : "Showing oldest first. Tap for newest first."}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [styles.button, { borderColor: colors.border, opacity: pressed ? 0.7 : 1 }]}
    >
      <Ionicons name={newestFirst ? "arrow-down" : "arrow-up"} size={14} color={colors.onSurface} />
      <Text style={[styles.text, { color: colors.onSurface }]}>{newestFirst ? "Newest first" : "Oldest first"}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
  },
  text: { fontFamily: fonts.medium, fontSize: 13 },
});
