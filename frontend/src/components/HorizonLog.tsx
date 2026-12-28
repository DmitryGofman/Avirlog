import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import Svg, { Circle, Path, SvgXml } from "react-native-svg";
import { useTheme } from "@/src/context/ThemeContext";
import { api, todayStr } from "@/src/lib/api";
import { SWARA } from "@/src/lib/swara";
import {
  BreathLog,
  fonts,
  journalTitle,
  NostrilState,
  STATE_META,
} from "@/src/theme/theme";

// Build the two static landscape illustrations once, including the reflections.
function world(sun: boolean) {
  let id = sun ? "sun" : "moon",
    stars = "",
    trees = "",
    water = "",
    rays = "";
  for (let i = 0; i < 40; i++) {
    let x = (i * 73 + 7) % 180,
      y = (i * i * 19 + 11) % 153;
    stars += `<circle cx="${x}" cy="${y}" r="${0.35 + (i % 4) * 0.23}" fill="#fff8de" opacity="${0.25 + (i % 5) * 0.15}"/>`;
  }
  for (let i = 0; i < 30; i++) {
    let x = ((i * 29) % 190) - 5,
      h = 8 + ((i * 17) % 31),
      y = 211 - Math.abs(x - 90) * 0.24;
    trees += `<path d="M${x} ${y - h}l${-h * 0.18} ${h * 0.48}h${h * 0.08}l${-h * 0.15} ${h * 0.3}h${h * 0.1}l${-h * 0.17} ${h * 0.3}h${h * 0.64}l${-h * 0.17} ${-h * 0.3}h${h * 0.1}l${-h * 0.15} ${-h * 0.3}h${h * 0.08}Z" fill="${sun ? "#673d36" : "#1b304c"}"/>`;
  }
  for (let i = 0; i < 28; i++) {
    let w = 3 + ((i * 17) % 34);
    water += `<path d="M${90 - w / 2 + Math.sin(i * 19) * 11} ${207 + i * 1.7}h${w}" stroke="${sun ? "#ffdb9b" : "#d1e1ff"}" stroke-width="${(i % 3) * 0.3 + 0.4}" opacity="${0.5 - i * 0.015}"/>`;
  }
  for (let i = 0; i < 24; i++)
    rays += `<path d="M90 42v${i % 2 ? 7 : 12}" transform="rotate(${i * 15} 90 93)" stroke="#fff1bf" opacity=".65" stroke-width=".7"/>`;
  return `<svg viewBox="0 0 180 340" preserveAspectRatio="none">
<defs>
<linearGradient id="${id}" x2="0%" y2="100%"><stop stop-color="${sun ? "#8b4c48" : "#20355a"}"/><stop offset=".47" stop-color="${sun ? "#f8af70" : "#718ab8"}"/><stop offset=".62" stop-color="${sun ? "#c17d55" : "#4e7097"}"/><stop offset="1" stop-color="${sun ? "#3a2426" : "#14233b"}"/></linearGradient>
<radialGradient cx="50%" cy="50%" r="50%" id="${id}g"><stop stop-color="${sun ? "#ffe3a3" : "#dceaff"}" stop-opacity=".6"/><stop offset="1" stop-color="${sun ? "#ffd391" : "#dceaff"}" stop-opacity="0"/></radialGradient>
<linearGradient id="${id}b" x2="0%" y2="100%"><stop stop-color="${sun ? "#3d2226" : "#101e35"}" stop-opacity="0"/><stop offset=".75" stop-color="${sun ? "#402728" : "#14243c"}"/></linearGradient>
</defs>
<rect width="180" height="340" fill="url(#${id})"/>
${sun ? "" : stars}
<circle cx="90" cy="93" r="78" fill="url(#${id}g)"/>
<circle cx="90" cy="93" r="57" fill="none" stroke="#fff4d9" stroke-width=".5" opacity=".34"/>
${sun ? rays + '<circle cx="90" cy="93" r="28" fill="#fff1c3"/>' : '<path d="M102 62A32 32 0 1 0 121 111A29 29 0 0 1 102 62" fill="#f2f3e7"/><path d="M121 69v12m-6-6h12" stroke="#fff9dd" stroke-width="1.2"/>'}
<path d="M0 166L24 133 39 149 65 117 95 155 113 136 128 146 156 115 180 146V205H0Z" fill="${sun ? "#c77d5b" : "#536e97"}"/>
<path d="M24 133l-4 15 8-5 11 6ZM65 117l-13 26 13-10 12 11ZM156 115l-13 29 13-16 17 12Z" fill="${sun ? "#f0b178" : "#9db3cd"}" opacity=".8"/>
<path d="M0 142L22 160 43 156 64 179 83 162 106 174 139 144 165 168 180 157V210H0Z" fill="${sun ? "#9b5542" : "#344d73"}"/>
<path d="M0 173Q34 183 77 201L102 202Q145 179 180 168V212H0Z" fill="${sun ? "#673d36" : "#1b304c"}"/>
${trees}
<path d="M0 207Q82 202 180 207V272H0Z" fill="${sun ? "#a7654c" : "#456587"}"/>
${water}
<path d="M0 208Q36 209 60 217L20 218 0 223ZM180 215L127 220 180 224Z" fill="${sun ? "#593432" : "#1b304c"}"/>
<path d="M0 221L40 236 77 252 120 248 180 225V340H0Z" fill="${sun ? "#4e2e2c" : "#1a2c45"}"/>
<rect y="210" width="180" height="130" fill="url(#${id}b)"/>
<path d="M7 243V89A83 83 0 0 1 173 89V243" fill="none" stroke="#fff4dc" stroke-width=".7" opacity=".28"/>
</svg>`;
}

const scenes = { left: world(false), right: world(true) };
export const Landscape = React.memo(function Landscape({
  side,
}: {
  side: "left" | "right";
}) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <SvgXml xml={scenes[side]} width="100%" height="100%" />
    </View>
  );
});

function TodayStrip() {
  const [logs, setLogs] = useState<BreathLog[]>([]);
  const router = useRouter();
  const { colors } = useTheme();
  useFocusEffect(
    useCallback(() => {
      let current = true;
      api<BreathLog[]>(`/logs?date=${todayStr()}`)
        .then((rows) => {
          if (current)
            setLogs(
              [...rows].sort(
                (a, b) => Date.parse(a.created_at) - Date.parse(b.created_at),
              ),
            );
        })
        .catch(() => {
          if (current) setLogs([]);
        });
      return () => {
        current = false;
      };
    }, []),
  );
  const last = logs[logs.length - 1];
  if (!last) return null;
  const meta = STATE_META[last.nostril_state];
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: "/history", params: { at: Date.now() } })}
      style={{ gap: 12, paddingVertical: 10 }}
    >
      <View style={styles.row}>
        <View
          style={{
            width: 9,
            height: 9,
            borderRadius: 5,
            backgroundColor: colors[meta.colorKey],
          }}
        />
        <Text
          style={{ fontFamily: fonts.medium, color: colors.onSurface, flex: 1 }}
        >
          {meta.label} ·{" "}
          {new Date(last.created_at).toLocaleTimeString(undefined, {
            hour: "numeric",
            minute: "2-digit",
          })}
        </Text>
        <Text
          style={{
            fontFamily: fonts.regular,
            fontSize: 13,
            color: colors.onSurfaceTertiary,
          }}
        >
          {logs.length} {logs.length === 1 ? "log" : "logs"} today
        </Text>
        <Ionicons
          name="chevron-forward"
          size={16}
          color={colors.onSurfaceTertiary}
        />
      </View>
      <View
        style={{
          flexDirection: "row",
          height: 7,
          borderRadius: 5,
          overflow: "hidden",
          gap: logs.length > 60 ? 0 : 2,
        }}
      >
        {logs.map((log) => (
          <View
            key={log.id}
            style={{
              flex: 1,
              backgroundColor: colors[STATE_META[log.nostril_state].colorKey],
            }}
          />
        ))}
      </View>
    </Pressable>
  );
}

interface Props {
  date: string;
  disabled: boolean;
  onLog: (side: NostrilState) => void;
  version: number;
  children?: React.ReactNode;
}

export function HorizonLog({
  date,
  disabled,
  onLog,
  version,
  children,
}: Props) {
  const { colors, mode } = useTheme();
  const router = useRouter();
  const { height, width } = useWindowDimensions();
  const sceneHeight = Math.max(
    235,
    Math.min(395, height * 0.41, (width - 54) * 1.1),
  );
  function choice(side: NostrilState) {
    const both = side === "both";
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={STATE_META[side].label}
        testID={`quick-log-${side}-button`}
        disabled={disabled}
        onPress={() => onLog(side)}
        style={({ pressed }) => [
          both
            ? [
                styles.both,
                {
                  backgroundColor: colors.surfaceSecondary,
                  borderColor: colors.border,
                },
              ]
            : styles.arch,
          {
            opacity: pressed ? 0.8 : 1,
            transform: [{ scale: pressed ? 0.98 : 1 }],
          },
        ]}
      >
        {side === "both" ? (
          <Svg width={48} height={40} viewBox="0 0 46 38">
            <Circle
              cx={17}
              cy={19}
              r={15}
              stroke={colors.stateLeft}
              fill={colors.stateLeft}
              fillOpacity={0.23}
            />
            <Circle
              cx={29}
              cy={19}
              r={15}
              stroke={colors.stateRight}
              fill={colors.stateRight}
              fillOpacity={0.23}
            />
            <Path
              d="M23 5.25A15 15 0 0 0 23 32.75A15 15 0 0 0 23 5.25"
              fill={colors.brand}
            />
          </Svg>
        ) : (
          <Landscape side={side} />
        )}
        <View style={{ alignItems: both ? "flex-start" : "center", gap: 2 }}>
          <Text
            style={[
              journalTitle,
              {
                color: both ? colors.onSurface : "#fff5e6",
                fontSize: both ? 25 : 31,
              },
            ]}
          >
            {STATE_META[side].label}
          </Text>
          <Text
            style={[
              styles.small,
              {
                color: both
                  ? colors.onSurfaceTertiary
                  : side === "left"
                    ? "#bed6ff"
                    : "#fac39c",
              },
            ]}
          >
            {SWARA[side].sanskrit}
          </Text>
        </View>
      </Pressable>
    );
  }
  return (
    <LinearGradient
      colors={[mode === "dark" ? "#202D41" : "#EFE3D3", colors.surface]}
      start={{ x: 1, y: 0 }}
      end={{ x: 0.4, y: 0.55 }}
      style={{ flex: 1 }}
    >
      <ScrollView
        contentContainerStyle={styles.page}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.row}>
          <Svg width={30} height={30} viewBox="0 0 24 24">
            <Path
              d="M10 20C1 19 1 8 10 3v17ZM14 20c9-1 9-12 0-17v17Z"
              stroke={colors.brand}
              strokeWidth={1.5}
              strokeLinejoin="round"
              fill="none"
            />
          </Svg>
          <Text
            style={{
              flex: 1,
              fontFamily: fonts.medium,
              fontSize: 15,
              letterSpacing: 3,
              color: colors.onSurface,
            }}
          >
            AVIRLOG
          </Text>
          <Pressable
            accessibilityLabel="Notes on the breath"
            accessibilityRole="button"
            testID="log-learn-button"
            onPress={() => router.push("/learn")}
            style={[
              styles.guide,
              {
                borderColor: colors.border,
                backgroundColor: colors.surfaceSecondary,
              },
            ]}
          >
            <Ionicons name="book-outline" size={20} color={colors.onSurface} />
          </Pressable>
        </View>
        <View style={{ gap: 6, marginVertical: height > 750 ? 12 : 2 }}>
          <Text style={[styles.small, { color: colors.brand }]}>{date}</Text>
          <Text
            style={[journalTitle, { fontSize: 35, color: colors.onSurface }]}
          >
            Notice your breath
          </Text>
          <Text
            style={{
              fontFamily: fonts.regular,
              color: colors.onSurfaceTertiary,
              fontSize: 14,
            }}
          >
            {children
              ? "Adjust the balance to match your airflow."
              : "Tap the side where air flows more freely."}
          </Text>
        </View>
        {children ? (
          <View style={{ height: Math.max(400, sceneHeight + 98) }}>
            {children}
          </View>
        ) : (
          <>
            <View
              style={{ flexDirection: "row", gap: 12, height: sceneHeight }}
            >
              {choice("left")}
              {choice("right")}
            </View>
            {choice("both")}
          </>
        )}
        <TodayStrip key={version} />
      </ScrollView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  page: {
    paddingHorizontal: 21,
    paddingTop: 18,
    paddingBottom: 24,
    gap: 14,
    width: "100%",
    maxWidth: 480,
    alignSelf: "center",
  },
  row: { flexDirection: "row", gap: 9, alignItems: "center" },
  small: {
    fontFamily: fonts.medium,
    fontSize: 10,
    letterSpacing: 2,
    textTransform: "uppercase",
  },
  guide: {
    width: 42,
    height: 42,
    borderWidth: 1,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
  },
  arch: {
    flex: 1,
    overflow: "hidden",
    borderTopLeftRadius: 120,
    borderTopRightRadius: 120,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
    justifyContent: "flex-end",
    paddingBottom: 16,
  },
  both: {
    flexDirection: "row",
    gap: 14,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderRadius: 20,
    minHeight: 76,
  },
});
