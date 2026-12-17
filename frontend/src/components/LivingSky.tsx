import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, Platform, StyleSheet, View } from "react-native";
import Svg, {
  Circle,
  Defs,
  G,
  Path,
  RadialGradient,
  Stop,
} from "react-native-svg";
import { useReducedMotion } from "react-native-reanimated";
import {
  celestialAt,
  moonLitPath,
  moonPhaseFraction,
  nowMinutes,
  paletteAt,
} from "@/src/lib/sky";

const stars = Array.from({ length: 98 }, (_, i) => ({
  x: (i * 137 + 23) % 390,
  y: (i * i * 31 + 19 * i + 73) % 535,
  r: 0.45 + (i % 5) * 0.22,
}));
const trees = Array.from({ length: 70 }, (_, i) => {
  const x = ((i * 157) % 400) - 5;
  const y = 675 - Math.abs(x - 195) * 0.36;
  const h = 10 + ((i * i * 17 + 3 * i) % 36);
  return `M${x} ${y - h}l${-h * 0.17} ${h * 0.5}h${h * 0.08}l${-h * 0.16} ${h * 0.32}h${h * 0.11}l${-h * 0.21} ${h * 0.34}h${h * 0.7}l${-h * 0.21} ${-h * 0.34}h${h * 0.11}l${-h * 0.16} ${-h * 0.32}h${h * 0.08}Z`;
}).join("");
const ripples = Array.from(
  { length: 40 },
  (_, i) =>
    `M${157 + ((i * 53) % 63)} ${669 + i * 1.95}h${6 + ((i * 23) % 37)}`,
).join("");

export function LivingSky() {
  const [minutes, setMinutes] = useState(nowMinutes);
  const reduced = useReducedMotion();
  const drift = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const id = setInterval(() => setMinutes(nowMinutes()), 60000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (reduced) return;
    const options = {
      duration: 17500,
      easing: Easing.inOut(Easing.sin),
      useNativeDriver: Platform.OS !== "web",
      isInteraction: false,
    };
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(drift, { ...options, toValue: 32 }),
        Animated.timing(drift, { ...options, toValue: 0 }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [drift, reduced]);
  const p = paletteAt(minutes),
    cel = celestialAt(minutes);
  const sunY = 63 + cel.sunTopPct * 5,
    moonY = 50 + cel.moonTopPct * 5;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <LinearGradient
        style={StyleSheet.absoluteFill}
        colors={["#10142D", p.sky1, p.sky2, p.mid, p.ink]}
        locations={[0, 0.36, 0.73, 0.87, 1]}
      />
      <Svg
        style={StyleSheet.absoluteFill}
        width="100%"
        height="100%"
        viewBox="0 0 390 800"
        preserveAspectRatio="none"
      >
        <Defs>
          <RadialGradient id="halo" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#FFF3BB" stopOpacity={0.66} />
            <Stop offset="1" stopColor="#FFE0AB" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <G opacity={p.starOpacity}>
          {stars.map(({ x, y, r }, i) => (
            <Circle
              key={i}
              cx={x}
              cy={y}
              r={r}
              fill="#F9EBD5"
              opacity={0.35 + (i % 6) * 0.12}
            />
          ))}
        </G>
        <G opacity={cel.sunOpacity}>
          <Circle cx={322} cy={sunY} r={85} fill="url(#halo)" />
          <Circle cx={322} cy={sunY} r={25} fill="#FFF1C9" />
        </G>
        <G opacity={cel.moonOpacity}>
          <Circle cx={322} cy={moonY} r={62} fill="url(#halo)" />
          <Circle cx={322} cy={moonY} r={19} fill="#42466A" />
          <Path
            d={moonLitPath(322, moonY, 19, moonPhaseFraction())}
            fill="#FFF3D9"
          />
        </G>
        <Path
          d="M0 442L34 483 67 459 134 538 155 524 202 574 244 514 260 526 321 437 344 466 390 409V696H0Z"
          fill={p.far}
        />
        <Path
          d="M321 437L289 503 318 476 344 492ZM390 409L351 476 382 449 390 455ZM67 459L40 499 66 481 102 501Z"
          fill="#FFF1DC"
          opacity={0.39}
        />
        <Path
          d="M0 510L61 556 95 530 142 581 161 570 198 618 276 546 295 559 338 495 390 545V695H0Z"
          fill={p.mid}
        />
        <Path
          d="M0 550Q73 583 118 621L196 650 280 592 305 602 390 522V688H0Z"
          fill={p.near}
        />
      </Svg>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { left: -36, transform: [{ translateX: drift }] },
        ]}
      >
        <Svg
          width="100%"
          height="100%"
          viewBox="0 0 390 800"
          preserveAspectRatio="none"
        >
          <Path
            d="M0 561Q92 592 264 594Q128 608 0 590ZM390 557Q337 583 213 609Q338 609 390 581ZM0 600Q85 613 251 635Q97 633 0 612Z"
            fill="#FFF4DC"
            opacity={0.17}
          />
        </Svg>
      </Animated.View>
      <Svg
        style={StyleSheet.absoluteFill}
        width="100%"
        height="100%"
        viewBox="0 0 390 800"
        preserveAspectRatio="none"
      >
        <Path d={trees} fill={p.ink} />
        <Path d="M0 602L195 673 390 602V675H0Z" fill={p.ink} />
        <Path d="M0 667H390V800H0Z" fill={p.mid} />
        <Path d={ripples} stroke="#FFEDC6" opacity={0.45} />
        <Path
          d="M0 652L167 679 73 685 154 703 213 719 390 705V800H0ZM390 645L215 678 390 688Z"
          fill={p.ink}
        />
      </Svg>
      <LinearGradient
        style={StyleSheet.absoluteFill}
        colors={["transparent", "rgba(9,10,28,.90)"]}
        locations={[0.76, 1]}
      />
    </View>
  );
}
