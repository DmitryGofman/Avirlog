// The small sky readout that sits beside the book on the Log screen: today's
// sunrise and sunset, today's moonrise and moonset, and a little moon in
// tonight's phase. The sun half and the moon half each have a switch in
// Settings. Everything is worked out on the device.
import { Feather } from "@expo/vector-icons";
import React, { useEffect, useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";

import { SkyInfoKind, SkyInfoSheet } from "@/src/components/SkyInfoSheet";
import { useDevicePrefs } from "@/src/lib/devicePrefs";
import { todayStr } from "@/src/lib/api";
import { clockLabel, localMoon, localSun } from "@/src/lib/place";
import { moonLitPath, moonPhaseFraction } from "@/src/lib/sky";
import { fonts } from "@/src/theme/theme";

export function phaseName(phase: number): string {
  const names = [
    "New moon", "Waxing crescent", "First quarter", "Waxing gibbous",
    "Full moon", "Waning gibbous", "Last quarter", "Waning crescent",
  ];
  return names[Math.round(phase * 8) % 8];
}

// The moon is always drawn in its own colours — a dark disc with the lit part
// pale — so it reads as a moon on any theme.
export function MoonGlyph({ size = 18, phase }: { size?: number; phase: number }) {
  const c = size / 2;
  const r = c - 1;
  return (
    <Svg width={size} height={size}>
      <Circle cx={c} cy={c} r={r} fill="#2A2D3A" stroke="#8A8FA3" strokeWidth={0.75} />
      <Path d={moonLitPath(c, c, r, phase)} fill="#F1ECD8" />
    </Svg>
  );
}

const time = (m: number | null) => (m === null ? "–" : clockLabel(m));

function useToday(): string {
  const [day, setDay] = useState(todayStr);
  useEffect(() => {
    const id = setInterval(() => setDay(todayStr()), 30000);
    return () => clearInterval(id);
  }, []);
  return day;
}

export function SkyBadge({ color, shadow }: { color: string; shadow?: boolean }) {
  const prefs = useDevicePrefs();
  // Worked out again when the date changes: the app can stay open past midnight,
  // and it used to go on showing yesterday's moonrise and moonset.
  const day = useToday();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const { phase, sun, moon } = useMemo(() => ({ phase: moonPhaseFraction(), sun: localSun(), moon: localMoon() }), [day]);
  const [info, setInfo] = useState<SkyInfoKind | null>(null);
  const showSun = prefs.home_sun && !!sun.city;
  if (!prefs.home_moon && !showSun) return null;
  const text = {
    fontFamily: fonts.medium,
    fontSize: 11,
    lineHeight: 14,
    color,
    fontVariant: ["tabular-nums" as const],
    ...(shadow ? { textShadowColor: "rgba(4,6,14,0.8)", textShadowRadius: 6 } : null),
  };
  const row = { flexDirection: "row" as const, alignItems: "center" as const, gap: 4 };
  return (
    <View testID="log-sky-badge" style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <View style={{ alignItems: "flex-end" }}>
        {showSun && (
          <Pressable
            testID="home-sun"
            accessibilityRole="button"
            hitSlop={8}
            onPress={() => setInfo("sun")}
            style={row}
            accessibilityLabel={`Sunrise ${clockLabel(sun.sunriseMin)}, sunset ${clockLabel(sun.sunsetMin)}`}
          >
            <Feather name="sun" size={11} color={color} />
            <Text style={text}>
              ↑{clockLabel(sun.sunriseMin)} ↓{clockLabel(sun.sunsetMin)}
            </Text>
          </Pressable>
        )}
        {prefs.home_moon && moon && (
          <Pressable
            testID="home-moon"
            accessibilityRole="button"
            hitSlop={8}
            onPress={() => setInfo("moon")}
            style={row}
            accessibilityLabel={`Moonrise ${time(moon.riseMin)}, moonset ${time(moon.setMin)}`}
          >
            <Feather name="moon" size={11} color={color} />
            <Text style={text}>
              ↑{time(moon.riseMin)} ↓{time(moon.setMin)}
            </Text>
          </Pressable>
        )}
      </View>
      {prefs.home_moon && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Moon: ${phaseName(phase)}. Open moon details`}
          hitSlop={8}
          onPress={() => setInfo("moon")}
        >
          <MoonGlyph size={22} phase={phase} />
        </Pressable>
      )}
      <SkyInfoSheet kind={info} onClose={() => setInfo(null)} phase={phase} moon={moon} sun={sun} />
    </View>
  );
}
