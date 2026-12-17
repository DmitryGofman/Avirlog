// The three banner buttons of the Living Banners design: moon-and-water for
// the left nostril, sun-and-flame for the right, and a thin eclipse banner
// between them for Both. The names are embroidered into the cloth itself
// (Left / Ida · Calming, Right / Pingala · Active, Both / Sushumna ·
// Balanced). Cloth physics = a slow sway from the rod plus a faster ripple;
// pressing kicks a wave through the fabric and glows blue / red / white.
import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, Pressable, StyleSheet, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { LinearGradient } from "expo-linear-gradient";
import { LeftBannerArt, RightBannerArt, BothBannerArt } from "./BannerArt";

import { NostrilState } from "@/src/theme/theme";

// JS driver on every platform: these transforms animate skewX, whose native
// animated-driver support is inconsistent across RN versions/architectures,
// and all values in one transform array must share a driver. The three loops
// are tiny — the JS driver costs nothing perceptible here.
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
  const reduced = useReducedMotion();
  const sway = useRef(new Animated.Value(0)).current;
  const ripple = useRef(new Animated.Value(0)).current;
  const wave = useRef(new Animated.Value(0)).current;
  const [clothHeight, setClothHeight] = useState(0);

  useEffect(() => {
    if (reduced) return;
    // Real cloth doesn't oscillate symmetrically: the gust pushes it out
    // faster than gravity settles it back, so each loop rises quicker than
    // it falls.
    const mk = (v: Animated.Value, up: number, down: number, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(v, { toValue: 1, duration: up, easing: Easing.out(Easing.sin), useNativeDriver: USE_NATIVE }),
          Animated.timing(v, { toValue: 0, duration: down, easing: Easing.inOut(Easing.sin), useNativeDriver: USE_NATIVE }),
        ]),
      );
    const a = mk(sway, 2600, 3700, swayDelay);
    const b = mk(ripple, 950, 1550, swayDelay / 2);
    a.start();
    b.start();
    return () => {
      a.stop();
      b.stop();
    };
  }, [sway, ripple, swayDelay, reduced]);

  const press = () => {
    wave.setValue(0);
    Animated.timing(wave, { toValue: 1, duration: 950, easing: Easing.out(Easing.quad), useNativeDriver: USE_NATIVE }).start();
    onPress(state);
  };

  const rotate = sway.interpolate({ inputRange: [0, 1], outputRange: ["-0.45deg", "0.5deg"] });
  const rippleSkew = ripple.interpolate({ inputRange: [0, 1], outputRange: ["-0.8deg", "1.1deg"] });
  const waveSkew = wave.interpolate({
    inputRange: [0, 0.14, 0.38, 0.62, 0.82, 1],
    outputRange: ["0deg", "5deg", "-4deg", "2.4deg", "-1.1deg", "0deg"],
  });
  // RN transforms pivot around the center, which would swing the banner's
  // top edge off the rod — sandwich the rotation/skew between translations
  // so the cloth hangs and moves from its hanging edge instead.
  const hangTransform =
    clothHeight > 0
      ? [
          { translateY: -clothHeight / 2 },
          { rotate },
          { skewX: rippleSkew },
          { skewX: waveSkew },
          { translateY: clothHeight / 2 },
        ]
      : [{ rotate }, { skewX: rippleSkew }, { skewX: waveSkew }];

  return (
    <Pressable
      testID={`quick-log-${state}-button`}
      accessibilityRole="button"
      accessibilityLabel={`Log ${state === "both" ? "both nostrils" : state + " nostril"}`}
      onPress={press}
      disabled={disabled}
      // No pressed-state transform: scaling or shifting the banner would pull
      // its straps off the rod (visible on long-press). The wave through the
      // cloth is the press feedback.
      style={thin ? styles.thinSlot : styles.slot}
    >
      <Animated.View
        onLayout={(e) => setClothHeight(e.nativeEvent.layout.height)}
        style={{ flex: 1, transform: reduced ? [] : hangTransform }}
      >
        {children}
      </Animated.View>
    </Pressable>
  );
}

interface BannerButtonsProps {
  disabled: boolean;
  onLog: (state: NostrilState) => void;
}

export function BannerButtons({ disabled, onLog }: BannerButtonsProps) {
  return (
    <View style={styles.rig}>
      <BannerRod />
      <View style={styles.row}>
        <Banner state="left" disabled={disabled} onPress={onLog} swayDelay={0}>
          <LeftBannerArt />
        </Banner>
        <Banner state="both" disabled={disabled} onPress={onLog} swayDelay={1100} thin>
          <BothBannerArt />
        </Banner>
        <Banner state="right" disabled={disabled} onPress={onLog} swayDelay={2600}>
          <RightBannerArt />
        </Banner>
      </View>
    </View>
  );
}

export function BannerRod() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <LinearGradient colors={["#FFE7AC", "#B77B46", "#5D3224", "#AE7743"]} style={styles.rod} />
      <View style={styles.rodCapL} />
      <View style={styles.rodCapR} />
    </View>
  );
}

const styles = StyleSheet.create({
  rig: { flex: 1, position: "relative", paddingTop: 8, minHeight: 260 },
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
    backgroundColor: "#AC7440", borderColor: "#F9D591", borderWidth: 2,
  },
  rodCapR: {
    position: "absolute",
    top: 4,
    right: -2,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: "#AC7440", borderColor: "#F9D591", borderWidth: 2,
  },
  row: { flex: 1, flexDirection: "row", justifyContent: "space-between", paddingTop: 0 },
  slot: { width: "38%", maxWidth: 176, height: "100%", maxHeight: 500 },
  thinSlot: { width: "17%", maxWidth: 72, height: "100%", maxHeight: 500 },
});
