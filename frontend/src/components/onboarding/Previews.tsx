// The pictures of the welcome pages: a Lock Screen with the reminder card and a
// notification, and a Home Screen with the widget. They follow the skin and
// colours in use, because the real ones do.
//
// Drawings, not the real surfaces (those are WidgetKit and ActivityKit and cannot
// run inside the app), so the words are copied from what ships:
//   · notification         → reminderContent() in src/lib/notifications.ts
//   · "Notice your breath" → BreathActivityView in targets/widget/index.swift
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import React, { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from "react-native-svg";

import { SplitArt } from "@/src/components/SkinArt";
import { MoonMark, SunMark } from "@/src/components/SplitLog";
import { useTheme } from "@/src/context/ThemeContext";
import { fonts, STATE_META } from "@/src/theme/theme";

const INK = "#1D2733";

// A full-size Svg goes inside an absolute-fill View, never straight in a padded
// one: on iPhone "100%" is then measured without the padding and falls short.

/** The three buttons as a widget draws them, in the skin in use. */
function Pad({ width, height, round = 14 }: { width: number; height: number; round?: number }) {
  const { skin, look } = useTheme();
  return skin === "split" ? (
    <SplitArt width={width} height={height} look={look} round={round} words />
  ) : (
    <View style={{ width, height, borderRadius: round, overflow: "hidden", backgroundColor: "#2B2E47", paddingHorizontal: 10, paddingTop: 6 }}>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {(["left", "both", "right"] as const).map((side) => {
          const hue = look.flags[side];
          const mark = Math.min(26, height * 0.26);
          return (
            <View key={side} style={{ flex: side === "both" ? 0.6 : 1, height: height - 12, alignItems: "center", justifyContent: "center", paddingBottom: height * 0.1, gap: 4 }}>
              <View pointerEvents="none" style={StyleSheet.absoluteFill}>
                <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
                  <Defs>
                    <LinearGradient id={`pad-${side}`} x1="0" y1="0" x2="0" y2="1">
                      <Stop offset="0" stopColor={hue.top} />
                      <Stop offset="1" stopColor={hue.hem} />
                    </LinearGradient>
                  </Defs>
                  <Path d="M0 0H100V86L50 100L0 86Z" fill={`url(#pad-${side})`} />
                </Svg>
              </View>
              {side === "both" ? null : (
                <View>{side === "left" ? <MoonMark color={hue.ink} size={mark} /> : <SunMark color={hue.ink} size={mark} />}</View>
              )}
              <Text style={{ fontFamily: fonts.semibold, fontSize: 13, color: hue.ink }}>{STATE_META[side].label}</Text>
            </View>
          );
        })}
      </View>
      <View style={styles.rod} />
    </View>
  );
}

/** A phone's screen, on a soft evening wallpaper. */
function Phone({ children, width }: { children: ReactNode; width: number }) {
  return (
    <View style={[styles.phone, { width }]}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width="100%" height="100%">
          <Defs>
            <LinearGradient id="wallpaper" x1="0" y1="0" x2="0.4" y2="1">
              <Stop offset="0" stopColor="#2A3352" />
              <Stop offset="0.6" stopColor="#5B5478" />
              <Stop offset="1" stopColor="#A8717A" />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#wallpaper)" />
        </Svg>
      </View>
      {children}
    </View>
  );
}

/** The Lock Screen when a reminder is due: the card, and a notification. */
export function LockScreenPreview({ width }: { width: number }) {
  const { skin } = useTheme();
  const inner = width - 24;
  const light = skin === "split";
  return (
    <View accessible accessibilityRole="image" accessibilityLabel="A Lock Screen with the AvirLog card and an AvirLog notification">
      <Phone width={width}>
        <Text style={styles.clock}>9:41</Text>
        <View style={[styles.card, { backgroundColor: light ? "#FFFFFF" : "#2B2E47" }]}>
          <View style={styles.cardHead}>
            <Text style={[styles.cardTitle, { color: light ? INK : "#FFFFFF" }]}>Notice your breath</Text>
            <Text style={[styles.cardTime, { color: light ? INK : "#FFFFFF" }]}>Due now</Text>
          </View>
          <Pad width={inner - 28} height={84} />
        </View>
        <View style={styles.notice}>
          <Image source={require("../../../assets/images/prism-icon.png")} style={styles.icon} />
          <View style={{ flex: 1 }}>
            <View style={styles.cardHead}>
              <Text style={styles.noticeTitle}>Breath check</Text>
              <Text style={styles.noticeTime}>now</Text>
            </View>
            <Text style={styles.noticeText}>Which nostril is active? Hold to log · Left / Both / Right</Text>
          </View>
        </View>
      </Phone>
    </View>
  );
}

/** The Home Screen with the widget among other apps. */
export function HomeScreenPreview({ width }: { width: number }) {
  const gap = 14;
  const cell = (width - 32 - gap * 3) / 4;
  const icon = (key: string) => <View key={key} style={{ width: cell, height: cell, borderRadius: cell * 0.24, backgroundColor: "rgba(255,255,255,0.2)" }} />;
  const wide = width - 32;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel="A Home Screen with the AvirLog widget above the other apps">
      <Phone width={width}>
        <View style={{ gap, paddingHorizontal: 4, paddingVertical: 6 }}>
          <View>
            <View style={styles.widget}>
              <Pad width={wide - 16} height={cell * 2} round={16} />
            </View>
            <Text style={styles.widgetName}>AvirLog</Text>
          </View>
          <View style={{ flexDirection: "row", gap }}>{["a", "b", "c", "d"].map(icon)}</View>
        </View>
      </Phone>
    </View>
  );
}

/** Control Center with AvirLog's four buttons (targets/widget/controls.swift). */
export function ControlCenterPreview({ width }: { width: number }) {
  const buttons: { name: string; icon: React.ComponentProps<typeof Ionicons>["name"] }[] = [
    { name: "Left", icon: "moon" },
    { name: "Both", icon: "contrast" },
    { name: "Right", icon: "sunny" },
    { name: "Breath check", icon: "leaf" },
  ];
  return (
    <View accessible accessibilityRole="image" accessibilityLabel="Control Center with four AvirLog buttons: Left, Both, Right and Breath check">
      <Phone width={width}>
        <View style={styles.controls}>
          {buttons.map((b) => (
            <View key={b.name} style={styles.control}>
              <View style={styles.controlDisc}>
                <Ionicons name={b.icon} size={24} color="#FFFFFF" />
              </View>
              <Text style={styles.controlName}>{b.name}</Text>
            </View>
          ))}
        </View>
      </Phone>
    </View>
  );
}

const styles = StyleSheet.create({
  controls: { flexDirection: "row", paddingVertical: 8 },
  control: { flex: 1, alignItems: "center", gap: 6 },
  controlDisc: { width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.24)" },
  controlName: { fontFamily: fonts.medium, fontSize: 12, color: "#FFFFFF" },
  rod: { position: "absolute", top: 4, left: 4, right: 4, height: 4, borderRadius: 2, backgroundColor: "#5C3D21" },
  phone: { alignSelf: "center", borderRadius: 30, overflow: "hidden", padding: 12, gap: 10 },
  clock: { fontFamily: fonts.semibold, fontSize: 46, color: "#FFFFFF", textAlign: "center", letterSpacing: -1, marginVertical: 2 },
  card: { borderRadius: 22, padding: 14, gap: 10 },
  cardHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  cardTitle: { fontFamily: fonts.semibold, fontSize: 16 },
  cardTime: { fontFamily: fonts.semibold, fontSize: 14 },
  notice: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 20, padding: 12, backgroundColor: "rgba(255,255,255,0.86)" },
  icon: { width: 36, height: 36, borderRadius: 9 },
  noticeTitle: { fontFamily: fonts.semibold, fontSize: 14, color: INK },
  noticeTime: { fontFamily: fonts.regular, fontSize: 12, color: "#5A6472" },
  noticeText: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 17, color: INK },
  widget: { borderRadius: 22, padding: 8, backgroundColor: "#FFFFFF" },
  widgetName: { fontFamily: fonts.medium, fontSize: 12, color: "#FFFFFF", textAlign: "center", marginTop: 5 },
});
