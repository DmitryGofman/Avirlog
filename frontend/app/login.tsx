import { Ionicons } from "@expo/vector-icons";
import {useTheme} from "@/src/context/ThemeContext";
import type {Palette} from "@/src/theme/theme";
import { Redirect, useRouter } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAuth } from "@/src/context/AuthContext";
import { fonts, radius, spacing } from "@/src/theme/theme";

const POINTS = [
  "Back up your logs to the cloud",
  "Sync across your devices",
  "Pick up where you left off",
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginScreen() {
  const {colors}=useTheme();
  const styles=loginStyles(colors);
  const { user, signIn, signUp, signInWithGoogle } = useAuth();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Staggered entrance: the brand settles first, the form follows.
  const heroIn = useRef(new Animated.Value(0)).current;
  const formIn = useRef(new Animated.Value(0)).current;
  const useNative = Platform.OS !== "web";

  useEffect(() => {
    Animated.stagger(140, [
      Animated.timing(heroIn, {
        toValue: 1,
        duration: 620,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: useNative,
      }),
      Animated.timing(formIn, {
        toValue: 1,
        duration: 620,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: useNative,
      }),
    ]).start();
  }, [heroIn, formIn, useNative]);

  // Once signed in, drop straight into the app.
  if (user) return <Redirect href="/(tabs)/log" />;

  const dismiss = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/log");
  };

  const submit = async () => {
    setError(null);
    if (!EMAIL_RE.test(email.trim())) {
      setError("Enter a valid email address.");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    setSubmitting(true);
    try {
      if (mode === "signin") await signIn(email, password);
      else await signUp(email, password);
    } catch (e: any) {
      setError(e.message ?? "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  };

  const google = async () => {
    setError(null);
    try {
      await signInWithGoogle();
    } catch {
      setError("Google sign-in failed. Try again.");
    }
  };

  return (
    <View style={styles.root}>
      <Pressable
        testID="auth-close-button"
        onPress={dismiss}
        hitSlop={12}
        style={[styles.closeBtn, { top: insets.top + spacing.md }]}
      >
        <Ionicons name="close" size={22} color={colors.onSurface} />
      </Pressable>
      <KeyboardAwareScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingTop: insets.top + spacing.xxxl, paddingBottom: insets.bottom + spacing.xl },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Animated.View
          style={[
            styles.hero,
            {
              opacity: heroIn,
              transform: [
                { translateY: heroIn.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) },
              ],
            },
          ]}
        >
          <Text testID="landing-app-name" style={styles.appName}>
            AvirLog
          </Text>
          <Text style={styles.subtitle}>Sign in to sync and back up your breath log.</Text>
          <View style={styles.points}>
            {POINTS.map((p, i) => (
              <View key={p} style={styles.pointRow}>
                <Text style={styles.pointIndex}>{i + 1}</Text>
                <Text style={styles.pointText}>{p}</Text>
              </View>
            ))}
          </View>
        </Animated.View>

        <Animated.View
          style={[
            styles.form,
            {
              opacity: formIn,
              transform: [
                { translateY: formIn.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) },
              ],
            },
          ]}
        >
          <View style={styles.modeRow}>
            <Pressable
              testID="auth-mode-signin"
              onPress={() => setMode("signin")}
              style={[styles.modeBtn, mode === "signin" && styles.modeBtnActive]}
            >
              <Text style={[styles.modeText, mode === "signin" && styles.modeTextActive]}>
                Sign in
              </Text>
            </Pressable>
            <Pressable
              testID="auth-mode-signup"
              onPress={() => setMode("signup")}
              style={[styles.modeBtn, mode === "signup" && styles.modeBtnActive]}
            >
              <Text style={[styles.modeText, mode === "signup" && styles.modeTextActive]}>
                Create account
              </Text>
            </Pressable>
          </View>

          <TextInput
            testID="auth-email-input"
            style={styles.input}
            placeholder="Email"
            placeholderTextColor={colors.onSurfaceTertiary}
            autoCapitalize="none"
            keyboardType="email-address"
            autoComplete="email"
            value={email}
            onChangeText={setEmail}
          />
          <TextInput
            testID="auth-password-input"
            style={styles.input}
            placeholder="Password"
            placeholderTextColor={colors.onSurfaceTertiary}
            secureTextEntry
            value={password}
            onChangeText={setPassword}
            onSubmitEditing={submit}
          />

          {error && (
            <Text testID="auth-error-text" style={styles.error}>
              {error}
            </Text>
          )}

          <Pressable
            testID="auth-submit-button"
            onPress={submit}
            disabled={submitting}
            style={[styles.submitBtn, submitting && { opacity: 0.7 }]}
          >
            {submitting ? (
              <ActivityIndicator color={colors.surface} />
            ) : (
              <Text style={styles.submitText}>
                {mode === "signin" ? "Sign in" : "Create account"}
              </Text>
            )}
          </Pressable>

          <View style={styles.dividerRow}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>or</Text>
            <View style={styles.dividerLine} />
          </View>

          <Pressable testID="auth-google-button" onPress={google} style={styles.googleBtn}>
            <Ionicons name="logo-google" size={18} color={colors.onSurface} />
            <Text style={styles.googleText}>Continue with Google</Text>
          </Pressable>

          <Pressable testID="auth-skip-button" onPress={dismiss} style={styles.skipBtn}>
            <Text style={styles.skipText}>Continue without an account</Text>
          </Pressable>
        </Animated.View>
      </KeyboardAwareScrollView>
    </View>
  );
}

const loginStyles=(colors:Palette) => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  closeBtn: {
    position: "absolute",
    right: spacing.xl,
    zIndex: 10,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surfaceTertiary,
    alignItems: "center",
    justifyContent: "center",
  },
  scroll: { flexGrow: 1, paddingHorizontal: spacing.xl, justifyContent: "flex-end" },
  hero: { marginBottom: spacing.xxl },
  appName: {
    fontFamily: fonts.bold,
    fontSize: 44,
    color: colors.onSurface,
    letterSpacing: -1,
  },
  subtitle: {
    fontFamily: fonts.regular,
    fontSize: 16,
    color: colors.onSurfaceTertiary,
    marginTop: spacing.sm,
  },
  points: { marginTop: spacing.xl, gap: spacing.md },
  pointRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  pointIndex: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    color: colors.surface,
    backgroundColor: colors.brand,
    width: 24,
    height: 24,
    borderRadius: 12,
    textAlign: "center",
    lineHeight: 24,
    overflow: "hidden",
  },
  pointText: { fontFamily: fonts.medium, fontSize: 15, color: colors.onSurfaceTertiary },
  form: { gap: spacing.md },
  modeRow: {
    flexDirection: "row",
    backgroundColor: colors.surfaceTertiary,
    borderRadius: radius.md,
    padding: 4,
  },
  modeBtn: {
    flex: 1,
    height: 40,
    borderRadius: radius.sm + 2,
    alignItems: "center",
    justifyContent: "center",
  },
  modeBtnActive: { backgroundColor: colors.onSurface },
  modeText: { fontFamily: fonts.medium, fontSize: 14, color: colors.onSurfaceTertiary },
  modeTextActive: { color: colors.surface },
  input: {
    height: 52,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceTertiary,
    borderWidth: 1,
    borderColor: colors.onSurfaceTertiary,
    paddingHorizontal: spacing.lg,
    fontFamily: fonts.regular,
    fontSize: 15,
    color: colors.onSurface,
  },
  error: { fontFamily: fonts.medium, fontSize: 13, color: colors.error },
  submitBtn: {
    height: 52,
    borderRadius: radius.md,
    backgroundColor: colors.onSurface,
    alignItems: "center",
    justifyContent: "center",
  },
  submitText: { fontFamily: fonts.semibold, fontSize: 16, color: colors.surface },
  dividerRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  dividerLine: { flex: 1, height: 1, backgroundColor: colors.surfaceTertiary },
  dividerText: { fontFamily: fonts.regular, fontSize: 13, color: colors.onSurfaceTertiary },
  googleBtn: {
    height: 52,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.onSurfaceTertiary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  googleText: { fontFamily: fonts.medium, fontSize: 15, color: colors.onSurface },
  skipBtn: { height: 44, alignItems: "center", justifyContent: "center", marginTop: spacing.xs },
  skipText: { fontFamily: fonts.medium, fontSize: 14, color: colors.onSurfaceTertiary },
});
