import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { ReactNode } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import { useTheme } from "@/src/context/ThemeContext";
import { fonts, journalTitle } from "@/src/theme/theme";

export const MONO = Platform.select({ ios: "Menlo", default: "monospace" });
export function Masthead({ large = false }: { large?: boolean }) {
  const { colors } = useTheme();
  const router = useRouter();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        borderBottomWidth: 2,
        borderColor: colors.onSurface,
        paddingVertical: large ? 6 : 4,
      }}
    >
      <Text
        style={{
          color: colors.onSurface,
          fontFamily: fonts.display,
          fontSize: large ? 44 : 25,
          letterSpacing: large ? -3 : -1.6,
        }}
      >
        AVIRLOG
      </Text>
      <Pressable
        testID="log-learn-button"
        accessibilityRole="button"
        accessibilityLabel="Breath guide"
        hitSlop={8}
        onPress={() => router.push("/learn")}
        style={{ padding: 4 }}
      >
        <Feather name="book-open" size={large ? 34 : 24} color={colors.onSurface} />
      </Pressable>
    </View>
  );
}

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
  return (
    <View style={{ paddingHorizontal: 16, paddingTop: topInset + 6, paddingBottom: 16 }}>
      <Masthead />
      {above}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 12 }}>
        {(["stateLeft", "stateBoth", "stateRight"] as const).map((k) => (
          <View
            key={k}
            style={{ backgroundColor: colors[k], width: 13, height: 13, borderRadius: 7, marginRight: -10 }}
          />
        ))}
        <Text
          style={{
            color: colors.onSurface,
            fontFamily: fonts.bold,
            marginLeft: 12,
            fontSize: 12,
            textTransform: "uppercase",
          }}
        >
          {subtitle ?? "Journal entry"}
        </Text>
      </View>
      <Text
        style={[
          journalTitle,
          { fontSize: title.length > 12 ? 30 : 44, letterSpacing: -2, color: colors.onSurface },
        ]}
      >
        {title}
      </Text>
    </View>
  );
}
