// A small still picture of a skin: the previews in Settings, and the picture on
// screens that have nothing to show yet.
import React from "react";
import { StyleSheet, Text, View } from "react-native";

import { FlagArt } from "@/src/components/FlagArt";
import { MoonMark, SunMark } from "@/src/components/SplitLog";
import { useTheme } from "@/src/context/ThemeContext";
import { darken, mix } from "@/src/lib/customTheme";
import { ClothKind, inkOn, Look, Skin } from "@/src/lib/skins";
import { wavePath } from "@/src/lib/splitGeometry";
import { fonts } from "@/src/theme/theme";
import Svg, { Path } from "react-native-svg";

export function FlagsArt({ height, look, cloth }: { height: number; look: Look; cloth: ClothKind }) {
  const h = height - 6;
  const w = (h * 146) / 404;
  return (
    <View accessible={false} style={{ height, alignSelf: "center" }}>
      <View style={{ flexDirection: "row", gap: w * 0.16, paddingHorizontal: w * 0.12, marginTop: 5 }}>
        <View style={{ width: w, height: h }}>
          <FlagArt side="left" cloth={cloth} hue={look.flags.left} words={height > 150} />
        </View>
        <View style={{ width: (h * 48) / 400, height: h * 0.97 }}>
          <FlagArt side="both" cloth={cloth} hue={look.flags.both} words={height > 150} />
        </View>
        <View style={{ width: w, height: h }}>
          <FlagArt side="right" cloth={cloth} hue={look.flags.right} words={height > 150} />
        </View>
      </View>
      <View style={[styles.rod, { height: Math.max(4, height * 0.025) }]} />
    </View>
  );
}

export function SplitArt({ width, height, look, stacked = false, words = false }: { width: number; height: number; look: Look; stacked?: boolean; words?: boolean }) {
  const { left, right } = look.split;
  const [inkL, inkR] = [inkOn(left), inkOn(right)];
  const mark = (c: string, ink: string) => (ink === "#FFFFFF" ? mix(c, c === right ? "#FBEBCB" : "#FFFFFF", 0.88) : darken(c, 0.7));
  const s = Math.min(width, height) * (words ? 0.26 : 0.32);
  const cell = { flex: 1, alignItems: "center" as const, justifyContent: "center" as const, gap: 6 };
  const disc = Math.min(width, height) * 0.2;
  // Marks sit a little outward, clear of the disc.
  const out = disc * 0.35;
  const away = (by: number) => ({ transform: stacked ? [{ translateY: by }] : [{ translateX: by }] });
  return (
    <View accessible={false} style={{ width, height, borderRadius: 16, overflow: "hidden", backgroundColor: left }}>
      <Svg
        width={width}
        height={height}
        style={{ position: "absolute", left: stacked ? 0 : width / 2 - 8, top: stacked ? height / 2 - 8 : 0 }}
      >
        <Path d={wavePath(stacked ? width : height, 110, stacked ? height : width, stacked)} fill={right} />
      </Svg>
      <View style={{ flex: 1, flexDirection: stacked ? "column" : "row" }}>
        <View style={[cell, away(-out)]}>
          <MoonMark color={mark(left, inkL)} size={s} />
          {words && <Text style={[styles.word, { color: inkL }]}>Left</Text>}
        </View>
        <View style={[cell, away(out)]}>
          <SunMark color={mark(right, inkR)} size={s} />
          {words && <Text style={[styles.word, { color: inkR }]}>Right</Text>}
        </View>
      </View>
      <View style={[styles.disc, { width: disc, height: disc, borderRadius: disc / 2, left: (width - disc) / 2, top: (height - disc) / 2 }]}>
        {words && disc > 34 && <Text style={styles.both}>Both</Text>}
      </View>
    </View>
  );
}

/** The skin in use, `height` tall. */
export function SkinArt({ height, words }: { height: number; words?: boolean }) {
  const { skin, cloth, look } = useTheme();
  const kind: Skin = skin;
  return (
    <View style={{ alignItems: "center" }} accessible accessibilityRole="image" accessibilityLabel="Left, Both and Right">
      {kind === "split" ? (
        <SplitArt width={height * 1.5} height={height} look={look} words={words} />
      ) : (
        <FlagsArt height={height} look={look} cloth={cloth} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  rod: { position: "absolute", top: 3, left: 0, right: 0, borderRadius: 4, backgroundColor: "#5C3D21" },
  word: { fontFamily: fonts.semibold, fontSize: 17 },
  disc: { position: "absolute", backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  both: { fontFamily: fonts.semibold, fontSize: 13, color: "#1D2733" },
});
