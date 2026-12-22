import {useReducedMotion} from "react-native-reanimated";
import React, { ReactNode } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

import { journalTitle , fonts, radius, spacing } from "@/src/theme/theme";
import { GlassFill } from "@/src/components/Glass";
import { useTheme } from "@/src/context/ThemeContext";

interface SheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
}

export function Sheet({ visible, onClose, title, children }: SheetProps) {
  const reduced = useReducedMotion();
  const { colors, glass, mode } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={visible} transparent animationType={reduced?"none":"slide"} onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <View style={styles.backdropWrap}>
          <Pressable
            testID="sheet-backdrop"
            style={[styles.backdrop, { backgroundColor: glass ? "rgba(0,0,0,0.28)" : "rgba(0,0,0,0.45)" }]}
            onPress={onClose}
          />
          <View
            style={[
              styles.sheet,
              {maxWidth: 520, width: "100%", alignSelf: "center" },
              {
                backgroundColor: glass ? "transparent" : colors.surfaceSecondary,
                paddingBottom: insets.bottom + spacing.lg,
              },
            ]}
          >
            {glass && <GlassFill tint={colors.surface} amount={0.72} dark={mode === "dark"} radius={{ top: radius.lg }} />}
            <View style={[styles.handle, { backgroundColor: colors.borderStrong }]} />
            {title ? (
              <View style={styles.titleRow}>
                <Text style={[styles.title, {flexShrink:1, ...journalTitle, fontSize: 21, lineHeight: 27 }, { color: colors.onSurface }]}>{title}</Text>
                <Pressable
                  testID="sheet-close-button"
                  onPress={onClose}
                  hitSlop={12}
                  style={[styles.closeBtn, { backgroundColor: colors.surfaceTertiary }]}
                >
                  <Ionicons name="close" size={18} color={colors.onSurfaceTertiary} />
                </Pressable>
              </View>
            ) : null}
            {children}
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  backdropWrap: { flex: 1, justifyContent: "flex-end" },
  backdrop: { ...StyleSheet.absoluteFillObject },
  sheet: {
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.sm,
    maxHeight: "90%",
  },
  handle: {
    alignSelf: "center",
    width: 36,
    height: 4,
    borderRadius: radius.pill,
    marginBottom: spacing.md,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.lg,
  },
  title: {
    fontFamily: fonts.semibold,
    fontSize: 20,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
});
