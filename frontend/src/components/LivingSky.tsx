// Full-screen living backdrop for the Log screen: gradient sky on the real
// clock, stars at night, sun by day, the moon in its true phase after dark,
// and three flat mountain ranges. Re-renders once a minute; the palette math
// lives in src/lib/sky.ts.
import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import Svg, { Circle, Path, Polygon, RadialGradient, Stop, Defs } from "react-native-svg";

import {
  celestialAt,
  customSky,
  moonLitPath,
  moonPhaseFraction,
  nowMinutes,
  paletteAt,
  SKY_TINTS,
  SkyPalette,
  SkyTint,
  tintPalette,
} from "@/src/lib/sky";
import { useTheme } from "@/src/context/ThemeContext";
import { nightTint } from "@/src/lib/finish";
import { useCustomTheme } from "@/src/lib/customThemeStore";
import { useDevicePrefs } from "@/src/lib/devicePrefs";
import { localMoon, localSun, solarMinutes } from "@/src/lib/place";

// How the chosen colour theme leans the scene (see SKY_TINTS in sky.ts).
export function useSkyTint(): SkyTint {
  const { paperName, themeName, night } = useTheme();
  const custom = useCustomTheme();
  const { banner_theme_tint } = useDevicePrefs();
  // Off = the scene's original colours, whatever the theme.
  const day = !banner_theme_tint
    ? SKY_TINTS.Prism
    : themeName === "Custom"
      ? customSky(custom.sky)
      : (SKY_TINTS[paperName] ?? SKY_TINTS.Prism);
  return night ? nightTint(day) : day;
}

export function useSkyPalette(): SkyPalette {
  const [minutes, setMinutes] = useState(nowMinutes);
  useEffect(() => {
    const id = setInterval(() => setMinutes(nowMinutes()), 60000);
    return () => clearInterval(id);
  }, []);
  const tint = useSkyTint();
  return useMemo(() => tintPalette(paletteAt(solarMinutes(minutes, localSun())), tint), [minutes, tint]);
}

// Star field is generated once and kept stable across re-renders.
function useStars(width: number, height: number) {
  const ref = useRef<{ x: number; y: number; o: number }[] | null>(null);
  if (!ref.current) {
    ref.current = Array.from({ length: 38 }, () => ({
      x: Math.random() * width,
      y: Math.random() * height * 0.6,
      o: 0.25 + Math.random() * 0.7,
    }));
  }
  return ref.current;
}

// Radius of the moon in the scene: close to the sun's disc.
const MOON_R = 30;

// `moonY`: the screen keeps a clear strip of sky at this height for the moon
// to cross (see the Log screen). Without it the moon arcs over the heading.
export function LivingSky({ moonY, moon = true }: { moonY?: number; moon?: boolean } = {}) {
  const { width, height } = useWindowDimensions();
  const [minutes, setMinutes] = useState(nowMinutes);
  useEffect(() => {
    const id = setInterval(() => setMinutes(nowMinutes()), 60000);
    return () => clearInterval(id);
  }, []);

  const tint = useSkyTint();
  // The scene runs on the real sun: its dawn is today's sunrise, its dusk
  // today's sunset (approximate — see src/lib/place.ts).
  const solar = useMemo(() => solarMinutes(minutes, localSun()), [minutes]);
  const palette = useMemo(() => tintPalette(paletteAt(solar), tint), [solar, tint]);
  const cel = useMemo(() => celestialAt(solar), [solar]);
  const stars = useStars(width, height);
  // The real moon: where it is between today's moonrise and moonset.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const crossing = useMemo(() => localMoon()?.crossing, [minutes]);

  const H = height;
  const W = width;
  // Mountain silhouettes — same shapes as the prototype, scaled to the screen.
  const farPts = `0,${0.55 * H} ${0.12 * W},${0.48 * H} ${0.26 * W},${0.54 * H} ${0.4 * W},${0.44 * H} ${0.55 * W},${0.53 * H} ${0.7 * W},${0.42 * H} ${0.84 * W},${0.52 * H} ${W},${0.46 * H} ${W},${H} 0,${H}`;
  const midPts = `0,${0.66 * H} ${0.16 * W},${0.6 * H} ${0.32 * W},${0.65 * H} ${0.5 * W},${0.58 * H} ${0.66 * W},${0.64 * H} ${0.82 * W},${0.59 * H} ${W},${0.63 * H} ${W},${H} 0,${H}`;
  const nearPts = `0,${0.74 * H} ${0.2 * W},${0.79 * H} ${0.42 * W},${0.72 * H} ${0.6 * W},${0.78 * H} ${0.78 * W},${0.74 * H} ${W},${0.78 * H} ${W},${H} 0,${H}`;

  const sunCy = (cel.sunTopPct / 100) * H + 60;
  // With a known place the moon follows its real crossing: up from the left
  // ridge, over the top, down to the right — by day too, when it is paler.
  // Without one it keeps the old fixed night arc.
  const real = crossing !== undefined;
  // A short screen has no clear sky for it (`moon` off): the times beside the
  // book still show its phase.
  const up = moon && (real ? crossing !== null : cel.moonOpacity > 0);
  const p = real ? crossing ?? 0 : 0.62;
  const moonCx = real ? W * (0.13 + 0.74 * p) : W * 0.62;
  // The only open sky in this scene is above the rod, so that is where the
  // moon crosses: from the left end of the rod, up over the heading, down to
  // the right end. Its lit face is kept soft so the heading stays readable.
  const moonCy = real
    ? moonY !== undefined
      ? moonY + 5 - 9 * Math.sin(Math.PI * p)
      : H * (0.2 - 0.075 * Math.sin(Math.PI * p)) : (cel.moonTopPct / 100) * H + 40;
  const daylight = 1 - Math.min(1, palette.starOpacity * 1.6);
  const moonOpacity = !up
    ? 0
    : real
      ? Math.min(1, Math.min(p, 1 - p) * 10) * (1 - 0.55 * daylight)
      : cel.moonOpacity;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <LinearGradient
        colors={[palette.sky1, palette.sky2, palette.sky2]}
        locations={[0, 0.72, 1]}
        style={StyleSheet.absoluteFill}
      />
      <Svg width={W} height={H} style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id="sunGrad" cx="42%" cy="38%" r="65%">
            <Stop offset="0" stopColor="#FFF6DC" />
            <Stop offset="1" stopColor="#F7DFA0" />
          </RadialGradient>
        </Defs>

        {/* stars */}
        {stars.map((s, i) => (
          <Circle
            key={i}
            cx={s.x}
            cy={s.y}
            r={1.1}
            fill="#DDE6FF"
            opacity={s.o * palette.starOpacity}
          />
        ))}

        {/* sun with soft halo rings */}
        {cel.sunOpacity > 0 && (
          <>
            <Circle cx={W / 2} cy={sunCy} r={92} fill="#FFF4D2" opacity={0.05 * cel.sunOpacity} />
            <Circle cx={W / 2} cy={sunCy} r={76} fill="#FFF4D2" opacity={0.07 * cel.sunOpacity} />
            <Circle cx={W / 2} cy={sunCy} r={60} fill="url(#sunGrad)" opacity={cel.sunOpacity} />
          </>
        )}

        {/* moon in its true phase */}
        {moonOpacity > 0 && (
          <>
            {/* glow, so it reads as a moon in the sky and not a badge */}
            <Circle cx={moonCx} cy={moonCy} r={MOON_R * 2.1} fill="#DCE4FF" opacity={0.05 * moonOpacity} />
            <Circle cx={moonCx} cy={moonCy} r={MOON_R * 1.5} fill="#DCE4FF" opacity={0.08 * moonOpacity} />
            <Circle cx={moonCx} cy={moonCy} r={MOON_R} fill="#39405C" opacity={0.9 * moonOpacity} />
            <Path d={moonLitPath(moonCx, moonCy, MOON_R, moonPhaseFraction())} fill="#F2EEDC" opacity={moonOpacity} />
          </>
        )}

        {/* mountains */}
        <Polygon points={farPts} fill={palette.far} />
        <Polygon points={midPts} fill={palette.mid} />
        <Polygon points={nearPts} fill={palette.near} />

        {/* lone pine on the near ridge */}
        <Path
          d={`M ${0.86 * W} ${0.755 * H} l 1.5 0 l 0 -34 l -1.5 0 Z`}
          fill={palette.ink}
        />
        <Path
          d={`M ${0.868 * W} ${0.685 * H} l -16 21 l 9 -1.5 l -14 16 l 12 -1.5 l -15 15 l 24 -6.5 l 24 6.5 l -15 -15 l 12 1.5 l -14 -16 l 9 1.5 Z`}
          fill={palette.ink}
        />
      </Svg>
    </View>
  );
}
