// The building blocks of the Settings pages: a card, and the kinds of line that
// go in it. Kept at module scope so a settings change does not remount a switch
// that is still moving.
import { Ionicons } from "@expo/vector-icons";
import React, { ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Switch, Text, View } from "react-native";

import { useTheme } from "@/src/context/ThemeContext";
import { DevicePrefs, setDevicePrefs, useDevicePrefs } from "@/src/lib/devicePrefs";
import { fonts } from "@/src/theme/theme";

/** Lines on one surface, with a hairline between them. */
export function Card({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  const lines = React.Children.toArray(children);
  return (
    <View style={[styles.card, { backgroundColor: colors.surfaceTertiary }]}>
      {lines.map((line, i) => (
        <View key={i} style={i ? { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border } : null}>
          {line}
        </View>
      ))}
    </View>
  );
}

/** Small print under a line or a card. */
export function Note({ children, testID, selectable }: { children: ReactNode; testID?: string; selectable?: boolean }) {
  const { colors } = useTheme();
  return (
    <Text testID={testID} selectable={selectable} style={[styles.sub, { color: colors.onSurfaceTertiary }]}>
      {children}
    </Text>
  );
}

export function Line({
  icon,
  label,
  sub,
  value,
  right,
  onPress,
  testID,
  danger,
}: {
  icon?: keyof typeof Ionicons.glyphMap;
  label: string;
  sub?: string;
  value?: string;
  right?: ReactNode;
  onPress?: () => void;
  testID: string;
  danger?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole={onPress ? "button" : undefined}
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.line, pressed && onPress ? { opacity: 0.6 } : null]}
    >
      {icon ? <Ionicons name={icon} size={20} color={danger ? colors.error : colors.onSurface} style={styles.icon} /> : null}
      <View style={styles.words}>
        <Text style={[styles.label, { color: danger ? colors.error : colors.onSurface }]}>{label}</Text>
        {sub ? <Note>{sub}</Note> : null}
      </View>
      {value ? (
        <Text numberOfLines={1} style={[styles.value, { color: colors.onSurfaceTertiary }]}>
          {value}
        </Text>
      ) : null}
      {right ?? (onPress && !danger ? <Ionicons name="chevron-forward" size={17} color={colors.onSurfaceTertiary} /> : null)}
    </Pressable>
  );
}

/** `value` is undefined until the settings have been read. */
export function SwitchLine({
  label,
  sub,
  value,
  onChange,
  testID,
}: {
  label: string;
  sub?: string;
  value: boolean | undefined;
  onChange: (on: boolean) => void;
  testID: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.line}>
      <View style={styles.words}>
        <Text style={[styles.label, { color: colors.onSurface }]}>{label}</Text>
        {sub ? <Note>{sub}</Note> : null}
      </View>
      {value === undefined ? (
        <ActivityIndicator size="small" color={colors.onSurface} />
      ) : (
        <Switch
          testID={testID}
          accessibilityLabel={label}
          value={value}
          onValueChange={onChange}
          trackColor={{ false: colors.border, true: colors.stateLeft }}
          thumbColor="#FFFFFF"
        />
      )}
    </View>
  );
}

type SwitchPref = { [K in keyof DevicePrefs]: DevicePrefs[K] extends boolean ? K : never }[keyof DevicePrefs];

/** A switch for a preference kept on this device only. */
export function PrefSwitch({ label, sub, pref, after }: { label: string; sub?: string; pref: SwitchPref; after?: () => void }) {
  const prefs = useDevicePrefs();
  return (
    <SwitchLine
      label={label}
      sub={sub}
      testID={`settings-${pref}-switch`}
      value={prefs[pref]}
      onChange={(v) => void setDevicePrefs({ [pref]: v } as Partial<DevicePrefs>).then(after)}
    />
  );
}

export interface Option<T> {
  value: T;
  label: string;
  testID?: string;
}

/** A question with a few answers side by side, one of them chosen. */
export function Segments<T extends string | number>({
  label,
  sub,
  options,
  value,
  onChange,
  testID,
}: {
  label: string;
  sub?: string;
  options: readonly Option<T>[];
  value: T | undefined;
  onChange: (v: T) => void;
  testID: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.block}>
      <Text style={[styles.label, { color: colors.onSurface }]}>{label}</Text>
      <View accessibilityRole="radiogroup" style={[styles.track, { backgroundColor: colors.surface }]}>
        {options.map((o) => {
          const on = o.value === value;
          return (
            <Pressable
              key={String(o.value)}
              testID={o.testID ?? `${testID}-${o.value}`}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              onPress={() => onChange(o.value)}
              style={[styles.segment, on ? { backgroundColor: colors.surfaceInverse } : null]}
            >
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
                style={[styles.segmentText, { color: on ? colors.onSurfaceInverse : colors.onSurface }]}
              >
                {o.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {sub ? <Note>{sub}</Note> : null}
    </View>
  );
}

export const styles = StyleSheet.create({
  card: { borderRadius: 18, marginBottom: 12, overflow: "hidden" },
  line: { flexDirection: "row", alignItems: "center", minHeight: 54, gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
  icon: { width: 22, textAlign: "center" },
  words: { flex: 1, gap: 3 },
  label: { fontFamily: fonts.medium, fontSize: 16 },
  sub: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18 },
  value: { fontFamily: fonts.regular, fontSize: 14, flexShrink: 1, maxWidth: "55%" },
  block: { paddingHorizontal: 16, paddingVertical: 14, gap: 10 },
  track: { flexDirection: "row", borderRadius: 13, padding: 3 },
  segment: { flex: 1, minHeight: 44, borderRadius: 10, alignItems: "center", justifyContent: "center", paddingHorizontal: 2 },
  segmentText: { fontFamily: fonts.medium, fontSize: 14, letterSpacing: -0.2 },
});
