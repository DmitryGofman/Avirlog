// Editor for the "Custom" colour theme: eight colours in three groups, each a
// swatch that opens a preset grid and a hex field. Changes apply live.
import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { useTheme } from "@/src/context/ThemeContext";
import { CustomTheme, lowContrast, normalizeHex } from "@/src/lib/customTheme";
import { resetCustomTheme, setCustomTheme, useCustomTheme } from "@/src/lib/customThemeStore";
import { fonts, radius, spacing } from "@/src/theme/theme";

const PRESETS = [
  // neutrals, light to dark
  "#FFFFFF", "#F6F4EE", "#D9D6CE", "#8A8D96", "#4A4F5A", "#20232B", "#0E1014",
  // blues, teals
  "#BFD6E6", "#7EA8D9", "#3F7FBF", "#2A4A8A", "#3E8571", "#2F6F6F", "#7FC4C0",
  // greens, golds
  "#8DB580", "#3F7A4F", "#E3C46A", "#C99A2E", "#8C6A1F", "#E8B89E", "#E8934A",
  // coppers, roses, violets
  "#B5652F", "#7E4234", "#D9654F", "#B0508A", "#7A5CC0", "#3A3E6E", "#C3A0F0",
];

const GROUPS: { title: string; items: [keyof CustomTheme, string][] }[] = [
  { title: "App", items: [["background", "Background"], ["text", "Text"]] },
  { title: "Lenses", items: [["left", "Left lens"], ["both", "Both lens"], ["right", "Right lens"]] },
  { title: "Banners", items: [["flagLeft", "Left flag"], ["flagBoth", "Both flag"], ["flagRight", "Right flag"]] },
];

function HexField({ id, value }: { id: keyof CustomTheme; value: string }) {
  const { colors } = useTheme();
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const valid = normalizeHex(text) !== null;
  return (
    <View>
      <TextInput
        testID={`custom-hex-${id}`}
        value={text}
        onChangeText={(t) => {
          setText(t);
          const n = normalizeHex(t);
          if (n) void setCustomTheme({ [id]: n });
        }}
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={7}
        accessibilityLabel="Hex colour"
        style={[
          styles.hex,
          { color: colors.onSurface, borderColor: valid ? colors.border : colors.error, backgroundColor: colors.surfaceTertiary },
        ]}
      />
      {!valid && <Text style={[styles.hint, { color: colors.error }]}>Use a colour like #3F7FBF</Text>}
    </View>
  );
}

function ColorRow({ id, label, value }: { id: keyof CustomTheme; label: string; value: string }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <View>
      <Pressable
        testID={`custom-color-${id}`}
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${value}`}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((o) => !o)}
        style={styles.row}
      >
        <View style={[styles.swatch, { backgroundColor: value, borderColor: colors.borderStrong }]} />
        <Text style={[styles.label, { color: colors.onSurface }]}>{label}</Text>
        <Text style={[styles.value, { color: colors.onSurfaceTertiary }]}>{value}</Text>
      </Pressable>
      {open && (
        <View style={styles.panel}>
          <View style={styles.grid}>
            {PRESETS.map((p) => (
              <Pressable
                key={p}
                testID={`custom-preset-${id}-${p.slice(1)}`}
                accessibilityRole="button"
                accessibilityLabel={`Use ${p}`}
                onPress={() => void setCustomTheme({ [id]: p })}
                style={[
                  styles.preset,
                  { backgroundColor: p, borderColor: p === value ? colors.onSurface : colors.border, borderWidth: p === value ? 2 : 1 },
                ]}
              />
            ))}
          </View>
          <HexField id={id} value={value} />
        </View>
      )}
    </View>
  );
}

export function CustomThemeEditor() {
  const { colors } = useTheme();
  const theme = useCustomTheme();
  return (
    <View testID="custom-theme-editor" style={{ marginTop: spacing.md }}>
      {GROUPS.map((g) => (
        <View key={g.title} style={{ marginBottom: spacing.md }}>
          <Text style={[styles.group, { color: colors.onSurfaceTertiary }]}>{g.title}</Text>
          {g.items.map(([id, label]) => (
            <ColorRow key={id} id={id} label={label} value={theme[id]} />
          ))}
        </View>
      ))}
      {lowContrast(theme) && (
        <Text testID="custom-contrast-warning" style={[styles.hint, { color: colors.error, marginBottom: spacing.sm }]}>
          Text and background are close in brightness, so reading may be hard.
        </Text>
      )}
      <Pressable
        testID="custom-reset"
        accessibilityRole="button"
        onPress={() => void resetCustomTheme()}
        style={[styles.reset, { borderColor: colors.borderStrong }]}
      >
        <Text style={[styles.label, { color: colors.onSurface, flex: 0 }]}>Reset to defaults</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { fontFamily: fonts.medium, fontSize: 12, letterSpacing: 0.6, textTransform: "uppercase", marginBottom: 2 },
  row: { flexDirection: "row", alignItems: "center", minHeight: 48, gap: spacing.md },
  swatch: { width: 28, height: 28, borderRadius: 14, borderWidth: 1 },
  label: { fontFamily: fonts.medium, fontSize: 15, flex: 1 },
  value: { fontFamily: fonts.medium, fontSize: 13 },
  panel: { paddingBottom: spacing.sm, gap: spacing.sm },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  preset: { width: 36, height: 36, borderRadius: 18 },
  hex: {
    fontFamily: fonts.medium,
    fontSize: 15,
    height: 44,
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
  },
  hint: { fontFamily: fonts.medium, fontSize: 13, marginTop: 4 },
  reset: {
    alignSelf: "flex-start",
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
    borderWidth: 1,
    borderRadius: radius.sm,
  },
});
