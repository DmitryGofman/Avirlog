// The Flags skin's three buttons, for when Skia is not there to draw the moving
// cloth (the web build). FlagRig is the one the iPhone app shows. The flags hang
// from the rod and a wave runs down them (see Cloth.tsx); pressing kicks a
// stronger wave through the fabric.
import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, Platform, Pressable, StyleSheet, View } from "react-native";
import { Cloth, STOPS } from "@/src/components/Cloth";
import { useSkyTint } from "@/src/components/LivingSky";
import { FlagArt } from "@/src/components/FlagArt";
import { useTheme } from "@/src/context/ThemeContext";
import { tintHex } from "@/src/lib/sky";
import { NostrilState } from "@/src/theme/theme";

// JS driver for the lean: it shares a transform array with layout-derived
// translations, and one small loop costs nothing perceptible.
const USE_NATIVE = false;

interface BannerProps {
  state: NostrilState;
  disabled: boolean;
  onPress: (state: NostrilState) => void;
  swayDelay: number;
  children: React.ReactNode; // the banner SVG
  thin?: boolean;
}

function Banner({ state, disabled, onPress, swayDelay, children, thin }: BannerProps) {
  const sway = useRef(new Animated.Value(0)).current;
  const wave = useRef(new Animated.Value(0)).current;
  const [size, setSize] = useState({ w: 0, h: 0 });

  useEffect(() => {
    // A slow lean of the whole banner from the rod; the cloth's own movement
    // (the wave that runs down it) is in <Cloth>.
    // One start delay, then a continuous linear phase; the sine shaping is in
    // the interpolation, so there are no pauses or stops inside the loop.
    const a = Animated.sequence([
      Animated.delay(swayDelay),
      Animated.loop(Animated.timing(sway, { toValue: 1, duration: 7700, easing: Easing.linear, useNativeDriver: USE_NATIVE })),
    ]);
    a.start();
    return () => a.stop();
  }, [sway, swayDelay]);

  const press = () => {
    wave.setValue(0);
    Animated.timing(wave, { toValue: 1, duration: 1100, easing: Easing.out(Easing.quad), useNativeDriver: Platform.OS !== "web" }).start();
    onPress(state);
  };

  const rotate = sway.interpolate({
    inputRange: STOPS,
    outputRange: STOPS.map((t) => `${(-0.3 * Math.cos(2 * Math.PI * t)).toFixed(4)}deg`),
  });
  // RN transforms pivot around the center, which would swing the banner's
  // top edge off the rod — sandwich the rotation between translations so the
  // cloth hangs from its hanging edge instead.
  const hangTransform =
    size.h > 0 ? [{ translateY: -size.h / 2 }, { rotate }, { translateY: size.h / 2 }] : [{ rotate }];

  return (
    <Pressable
      testID={`quick-log-${state}-button`}
      accessibilityLabel={`Log ${state === "both" ? "both nostrils" : state + " nostril"}`}
      onPress={press}
      disabled={disabled}
      // No pressed-state transform: scaling or shifting the banner would pull
      // its straps off the rod (visible on long-press). The wave through the
      // cloth is the press feedback.
      style={thin ? styles.thinSlot : styles.slot}
    >
      <Animated.View
        onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
        style={{ flex: 1, transform: hangTransform }}
      >
        <Cloth width={size.w} height={size.h} amplitude={thin ? 3 : 4.5} delay={swayDelay} kick={wave}>
          {children}
        </Cloth>
      </Animated.View>
    </Pressable>
  );
}

interface BannerButtonsProps {
  disabled: boolean;
  onLog: (state: NostrilState) => void;
}

export function BannerButtons({ disabled, onLog }: BannerButtonsProps) {
  const tint = useSkyTint();
  const { look, cloth } = useTheme();
  return (
    <View style={styles.rig}>
      <View style={[styles.rod, { backgroundColor: tintHex("#5C3D21", tint) }]} />
      <View style={[styles.rodCapL, { backgroundColor: tintHex("#6E4A2A", tint) }]} />
      <View style={[styles.rodCapR, { backgroundColor: tintHex("#6E4A2A", tint) }]} />
      <View style={styles.row}>
        <Banner state="left" disabled={disabled} onPress={onLog} swayDelay={0}>
          <FlagArt side="left" cloth={cloth} hue={look.flags.left} />
        </Banner>
        <Banner state="both" disabled={disabled} onPress={onLog} swayDelay={1100} thin>
          <FlagArt side="both" cloth={cloth} hue={look.flags.both} />
        </Banner>
        <Banner state="right" disabled={disabled} onPress={onLog} swayDelay={2600}>
          <FlagArt side="right" cloth={cloth} hue={look.flags.right} />
        </Banner>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  rig: { flex: 1, position: "relative", paddingTop: 8, minHeight: 320 },
  rod: {
    position: "absolute",
    top: 8,
    left: 2,
    right: 2,
    height: 9,
    borderRadius: 5,
    backgroundColor: "#5C3D21",
  },
  rodCapL: {
    position: "absolute",
    top: 4,
    left: -2,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: "#6E4A2A",
  },
  rodCapR: {
    position: "absolute",
    top: 4,
    right: -2,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: "#6E4A2A",
  },
  row: { flex: 1, flexDirection: "row", justifyContent: "space-between", paddingTop: 0 },
  slot: { width: "39%", maxWidth: 176, height: "100%", maxHeight: 500 },
  thinSlot: { width: "12%", maxWidth: 52, height: "97%", maxHeight: 484 },
});
