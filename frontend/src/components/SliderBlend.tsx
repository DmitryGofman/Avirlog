import React, { useState } from "react";
import { Pressable, Text, View } from "react-native";
import Slider from "@react-native-community/slider";
import { useTheme } from "@/src/context/ThemeContext";
import { fonts, radius } from "@/src/theme/theme";
import { hapticTick } from "@/src/lib/haptics";

export function SliderBlend({ disabled, onLog }: { disabled: boolean; onLog: (right: number) => void }) {
  const { colors } = useTheme();
  const [right, setRight] = useState(50);
  return (
    <View style={{ marginHorizontal: 20, marginTop: 16 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Text style={{ fontFamily: fonts.medium, color: colors.onSurfaceSecondary }}>Left {100 - right}%</Text>
        <Text style={{ fontFamily: fonts.medium, color: colors.onSurfaceSecondary }}>Right {right}%</Text>
      </View>
      <Slider
        testID="blend-slider"
        accessibilityLabel="Right airflow percentage"
        disabled={disabled}
        style={{ height: 40 }}
        minimumValue={0}
        maximumValue={100}
        step={5}
        value={right}
        onValueChange={(v) => {
          setRight(v);
          hapticTick();
        }}
        minimumTrackTintColor={colors.stateLeft}
        maximumTrackTintColor={colors.stateRight}
        thumbTintColor={colors.onSurface}
      />
      <Pressable
        testID="blend-log-button"
        accessibilityRole="button"
        disabled={disabled}
        onPress={() => onLog(right)}
        style={{ backgroundColor: colors.onSurface, padding: 14, borderRadius: radius.pill, alignItems: "center" }}
      >
        <Text style={{ fontFamily: fonts.semibold, fontSize: 16, color: colors.surface }}>
          Log balance · {100 - right} / {right}
        </Text>
      </Pressable>
    </View>
  );
}
