import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { ReactNode } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import { useTheme } from "@/src/context/ThemeContext";
import { fonts, journalTitle } from "@/src/theme/theme";

export const MONO = Platform.select({ ios: "Menlo", default: "monospace" });
// `beside` sits immediately to the left of the book.
export function Masthead({ large = false, beside }: { large?: boolean; beside?: ReactNode }) {
  const { colors } = useTheme();
  const router = useRouter();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingVertical: large ? 8 : 4,
      }}
    >
      <Text
        style={{
          color: colors.onSurface,
          fontFamily: fonts.semibold,
          fontSize: large ? 22 : 17,
          letterSpacing: -0.3,
        }}
      >
        AvirLog
      </Text>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      {beside}
      <Pressable
        testID="log-learn-button"
        accessibilityRole="button"
        accessibilityLabel="Notes on the breath"
        hitSlop={8}
        onPress={() => router.push("/learn")}
        style={{ padding: 4 }}
      >
        <Feather name="book-open" size={large ? 22 : 20} color={colors.onSurfaceTertiary} />
      </Pressable>
      </View>
    </View>
  );
}

// The heading of a main screen: its name, large, with the guide beside it.
export function ScreenHeader({
  title,
  subtitle,
  topInset,
  above,
}: {
  index: string;
  title: string;
  subtitle?: string;
  topInset: number;
  above?: ReactNode;
}) {
  const { colors } = useTheme();
  const router = useRouter();
  return (
    <View style={{ paddingHorizontal: 20, paddingTop: topInset + 12, paddingBottom: 14 }}>
      {above}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text
            accessibilityRole="header"
            numberOfLines={1}
            adjustsFontSizeToFit
            style={[journalTitle, { fontSize: title.length > 12 ? 26 : 32, lineHeight: 40, letterSpacing: -0.7, color: colors.onSurface }]}
          >
            {title}
          </Text>
          {subtitle ? (
            <Text style={{ color: colors.onSurfaceTertiary, fontFamily: fonts.medium, fontSize: 14 }}>{subtitle}</Text>
          ) : null}
        </View>
        <Pressable
          testID="log-learn-button"
          accessibilityRole="button"
          accessibilityLabel="Notes on the breath"
          hitSlop={6}
          onPress={() => router.push("/learn")}
          style={{ width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: colors.surfaceTertiary }}
        >
          <Feather name="book-open" size={17} color={colors.onSurface} />
        </Pressable>
      </View>
    </View>
  );
}
