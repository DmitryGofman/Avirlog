// "Ice & Fire" press feedback for the Log screen. Left washes the screen cold
// (blue grade, frost creeping in from the edges, falling snow). Right warms it
// (heat glow from below, rising embers). Both glows white from the left and
// right edges, evenly, leaving the middle clear. Runs ~2s, then melts back. Purely decorative: the overlay
// never intercepts touches.
import { LinearGradient } from "expo-linear-gradient";
import React, { forwardRef, useImperativeHandle, useRef, useState } from "react";
import { Animated, Easing, Platform, StyleSheet, useWindowDimensions } from "react-native";

import { NostrilState } from "@/src/theme/theme";

const USE_NATIVE = Platform.OS !== "web";

const SNOW_COUNT = 16;
const EMBER_COUNT = 12;
const EFFECT_MS = 1800;
const FADE_IN_MS = 400;
const FADE_OUT_MS = 900;
// Overall strength of the burst layer. Kept well under 1 so logging reads as a
// soft tint rather than a full-screen flash.
const INTENSITY = 0.42;

export interface IceFireEffectHandle {
  trigger: (state: NostrilState) => void;
}

interface ParticleCfg {
  progress: Animated.Value;
  x: number; // 0..1 of screen width
  delay: number;
  duration: number;
  size: number;
  sway: number; // horizontal drift in px, sign included
}

function makeParticles(count: number): ParticleCfg[] {
  return Array.from({ length: count }, () => ({
    progress: new Animated.Value(0),
    x: Math.random(),
    delay: Math.random() * 600,
    duration: 1800 + Math.random() * 1600,
    size: 3 + Math.random() * 4,
    sway: (Math.random() - 0.5) * 60,
  }));
}

export const IceFireEffect = forwardRef<IceFireEffectHandle>(function IceFireEffect(_props, ref) {
  const { width, height } = useWindowDimensions();
  const [mode, setMode] = useState<"cold" | "warm" | "balance" | null>(null);

  const master = useRef(new Animated.Value(0)).current; // gates the whole layer
  const snow = useRef(makeParticles(SNOW_COUNT)).current;
  const embers = useRef(makeParticles(EMBER_COUNT)).current;
  const running = useRef<Animated.CompositeAnimation | null>(null);

  useImperativeHandle(ref, () => ({
    trigger: (state: NostrilState) => {
      running.current?.stop();

      if (state === "both") {
        // Balance: white light from both sides at once. No ring.
        setMode("balance");
        master.setValue(0);
        running.current = Animated.sequence([
          Animated.timing(master, {
            toValue: 1,
            duration: FADE_IN_MS,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: USE_NATIVE,
          }),
          Animated.delay(EFFECT_MS - FADE_IN_MS - FADE_OUT_MS),
          Animated.timing(master, {
            toValue: 0,
            duration: FADE_OUT_MS,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: USE_NATIVE,
          }),
        ]);
        running.current.start(({ finished }) => {
          if (finished) setMode(null);
        });
        return;
      }

      const particles = state === "left" ? snow : embers;
      setMode(state === "left" ? "cold" : "warm");
      master.setValue(0);

      for (const p of particles) {
        p.progress.setValue(0);
        Animated.sequence([
          Animated.delay(p.delay),
          Animated.timing(p.progress, {
            toValue: 1,
            duration: p.duration,
            easing: Easing.linear,
            useNativeDriver: USE_NATIVE,
          }),
        ]).start();
      }

      running.current = Animated.sequence([
        Animated.timing(master, {
          toValue: 1,
          duration: FADE_IN_MS,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: USE_NATIVE,
        }),
        Animated.delay(EFFECT_MS - FADE_IN_MS - FADE_OUT_MS),
        Animated.timing(master, {
          toValue: 0,
          duration: FADE_OUT_MS,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: USE_NATIVE,
        }),
      ]);
      running.current.start(({ finished }) => {
        if (finished) setMode(null);
      });
    },
  }));

  const renderParticle = (p: ParticleCfg, i: number, kind: "snow" | "ember") => {
    const falls = kind === "snow";
    const translateY = p.progress.interpolate({
      inputRange: [0, 1],
      outputRange: falls ? [-30, height + 30] : [height + 30, -60],
    });
    // Piecewise drift approximating a gentle sine sway.
    const translateX = p.progress.interpolate({
      inputRange: [0, 0.25, 0.5, 0.75, 1],
      outputRange: [0, p.sway, 0, -p.sway, 0],
    });
    const opacity = p.progress.interpolate({
      inputRange: [0, 0.08, 0.9, 1],
      outputRange: [0, 1, 1, 0],
    });
    return (
      <Animated.View
        key={`${kind}-${i}`}
        style={[
          styles.particle,
          {
            left: p.x * width,
            width: p.size,
            height: p.size,
            borderRadius: p.size / 2,
            backgroundColor: falls ? "#E4F0F8" : i % 2 ? "#E39A5C" : "#C9712F",
            opacity,
            transform: [{ translateY }, { translateX }],
          },
        ]}
      />
    );
  };

  const layerOpacity = master.interpolate({ inputRange: [0, 1], outputRange: [0, INTENSITY] });

  return (
    <Animated.View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {mode === "cold" && (
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: layerOpacity }]}>
          <LinearGradient
            colors={["rgba(191,214,230,0.34)", "rgba(140,175,205,0.10)", "rgba(110,150,185,0.24)"]}
            style={StyleSheet.absoluteFill}
          />
          {/* frost creeping in from every edge */}
          <LinearGradient colors={["rgba(205,226,240,0.38)", "transparent"]} style={[styles.frost, styles.frostTop]} />
          <LinearGradient colors={["transparent", "rgba(205,226,240,0.38)"]} style={[styles.frost, styles.frostBottom]} />
          <LinearGradient
            colors={["rgba(205,226,240,0.30)", "transparent"]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={[styles.frostSide, styles.frostLeft]}
          />
          <LinearGradient
            colors={["transparent", "rgba(205,226,240,0.30)"]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={[styles.frostSide, styles.frostRight]}
          />
          {snow.map((p, i) => renderParticle(p, i, "snow"))}
        </Animated.View>
      )}

      {mode === "warm" && (
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: layerOpacity }]}>
          <LinearGradient
            colors={["rgba(214,140,80,0.12)", "rgba(200,115,55,0.07)", "rgba(181,101,47,0.36)"]}
            style={StyleSheet.absoluteFill}
          />
          <LinearGradient
            colors={["transparent", "rgba(196,106,44,0.42)"]}
            style={[styles.frost, styles.frostBottom, { height: "32%" }]}
          />
          {embers.map((p, i) => renderParticle(p, i, "ember"))}
        </Animated.View>
      )}

      {mode === "balance" && (
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: layerOpacity }]}>
          {/* white light from the left and right edges only; the middle stays clear */}
          <LinearGradient
            colors={["rgba(255,255,255,0.85)", "rgba(255,255,255,0.28)", "transparent"]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={[styles.glowSide, styles.frostLeft]}
          />
          <LinearGradient
            colors={["transparent", "rgba(255,255,255,0.28)", "rgba(255,255,255,0.85)"]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={[styles.glowSide, styles.frostRight]}
          />
        </Animated.View>
      )}

    </Animated.View>
  );
});

const styles = StyleSheet.create({
  particle: { position: "absolute", top: 0 },
  glowSide: { position: "absolute", top: 0, bottom: 0, width: "30%" },
  frost: { position: "absolute", left: 0, right: 0, height: "18%" },
  frostTop: { top: 0 },
  frostBottom: { bottom: 0 },
  frostSide: { position: "absolute", top: 0, bottom: 0, width: "14%" },
  frostLeft: { left: 0 },
  frostRight: { right: 0 },
});
