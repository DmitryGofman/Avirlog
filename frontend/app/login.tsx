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

import { useToast } from "@/src/components/Toast";
import { useAuth } from "@/src/context/AuthContext";
import { GOOGLE_SIGNIN_ENABLED } from "@/src/lib/config";
import { fonts, radius, spacing } from "@/src/theme/theme";

type Stage = "form" | "forgot" | "reset" | "verify";

const POINTS = [
  "Back up your logs to your account",
  "Sync across your devices",
  "Pick up where you left off",
];

const MIN_PASSWORD = 8;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginScreen() {
  const {colors}=useTheme();
  const styles=loginStyles(colors);
  const {
    user,
    signIn,
    signUp,
    signInWithGoogle,
    forgotPassword,
    resetPassword,
    verifyEmail,
    resendVerification,
  } = useAuth();
  const { showToast } = useToast();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [stage, setStage] = useState<Stage>("form");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [info, setInfo] = useState<string | null>(null);
  // Stays true while the "check your email" step is showing, so signing up
  // (which sets `user`) does not bounce straight into the app.
  const [holdRedirect, setHoldRedirect] = useState(false);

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
  if (user && !holdRedirect) return <Redirect href="/(tabs)/log" />;

  const dismiss = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/log");
  };

  const goStage = (next: Stage) => {
    setError(null);
    setInfo(null);
    setCode("");
    setNewPassword("");
    setStage(next);
  };

  const submit = async () => {
    setError(null);
    setInfo(null);
    if (!EMAIL_RE.test(email.trim())) {
      setError("Enter a valid email address.");
      return;
    }
    if (password.length < MIN_PASSWORD) {
      setError(`Password must be at least ${MIN_PASSWORD} characters.`);
      return;
    }
    setSubmitting(true);
    try {
      if (mode === "signin") {
        const report = await signIn(email, password);
        if (report?.message) showToast(report.message);
      } else {
        setHoldRedirect(true);
        const report = await signUp(email, password);
        setInfo(report?.message ?? null);
        setStage("verify");
      }
    } catch (e: any) {
      setHoldRedirect(false);
      setError(e.message ?? "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  };

  const sendResetCode = async () => {
    setError(null);
    if (!EMAIL_RE.test(email.trim())) {
      setError("Enter a valid email address.");
      return;
    }
    setSubmitting(true);
    try {
      await forgotPassword(email);
      setCode("");
      setStage("reset");
      setInfo("If that email has an account, a 6-digit code is on its way.");
    } catch (e: any) {
      setError(e.message ?? "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  };

  const submitReset = async () => {
    setError(null);
    if (code.trim().length !== 6) {
      setError("Enter the 6-digit code from your email.");
      return;
    }
    if (newPassword.length < MIN_PASSWORD) {
      setError(`Password must be at least ${MIN_PASSWORD} characters.`);
      return;
    }
    setSubmitting(true);
    try {
      await resetPassword(email, code, newPassword);
      setPassword("");
      setMode("signin");
      goStage("form");
      setInfo("Password updated. Sign in with your new password.");
    } catch (e: any) {
      setError(e.message ?? "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  };

  const finishVerify = () => {
    setHoldRedirect(false);
    dismiss();
  };

  const submitVerify = async () => {
    setError(null);
    if (code.trim().length !== 6) {
      setError("Enter the 6-digit code from your email.");
      return;
    }
    setSubmitting(true);
    try {
      await verifyEmail(code);
      showToast("Email verified");
      finishVerify();
    } catch (e: any) {
      setError(e.message ?? "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  };

  const resend = async () => {
    setError(null);
    try {
      await resendVerification();
      setInfo("A new code is on its way.");
    } catch (e: any) {
      setError(e.message ?? "Something went wrong.");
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
        accessibilityRole="button"
        accessibilityLabel="Close"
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
          {stage === "form" && (
            <>
              <View style={styles.modeRow}>
                <Pressable
                  testID="auth-mode-signin"
                  accessibilityRole="button"
                  accessibilityLabel="Sign in"
                  onPress={() => setMode("signin")}
                  style={[styles.modeBtn, mode === "signin" && styles.modeBtnActive]}
                >
                  <Text style={[styles.modeText, mode === "signin" && styles.modeTextActive]}>
                    Sign in
                  </Text>
                </Pressable>
                <Pressable
                  testID="auth-mode-signup"
                  accessibilityRole="button"
                  accessibilityLabel="Create account"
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
                accessibilityLabel="Email"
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
                accessibilityLabel="Password"
                style={styles.input}
                placeholder="Password"
                placeholderTextColor={colors.onSurfaceTertiary}
                secureTextEntry
                autoCapitalize="none"
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                value={password}
                onChangeText={setPassword}
                onSubmitEditing={submit}
              />
              {mode === "signup" && (
                <Text testID="auth-password-hint" style={styles.hint}>
                  At least {MIN_PASSWORD} characters. Any logs already on this device are backed up to your
                  account.
                </Text>
              )}
            </>
          )}

          {stage === "forgot" && (
            <>
              <Text style={styles.stageTitle}>Reset your password</Text>
              <Text style={styles.hint}>Enter your email and we will send a 6-digit code.</Text>
              <TextInput
                testID="auth-forgot-email-input"
                accessibilityLabel="Email"
                style={styles.input}
                placeholder="Email"
                placeholderTextColor={colors.onSurfaceTertiary}
                autoCapitalize="none"
                keyboardType="email-address"
                autoComplete="email"
                value={email}
                onChangeText={setEmail}
                onSubmitEditing={sendResetCode}
              />
            </>
          )}

          {stage === "reset" && (
            <>
              <Text style={styles.stageTitle}>Enter your code</Text>
              <TextInput
                testID="auth-reset-code-input"
                accessibilityLabel="6-digit code"
                style={styles.input}
                placeholder="6-digit code"
                placeholderTextColor={colors.onSurfaceTertiary}
                keyboardType="number-pad"
                maxLength={6}
                autoComplete="one-time-code"
                value={code}
                onChangeText={setCode}
              />
              <TextInput
                testID="auth-reset-password-input"
                accessibilityLabel="New password"
                style={styles.input}
                placeholder="New password"
                placeholderTextColor={colors.onSurfaceTertiary}
                secureTextEntry
                autoCapitalize="none"
                autoComplete="new-password"
                value={newPassword}
                onChangeText={setNewPassword}
                onSubmitEditing={submitReset}
              />
              <Text style={styles.hint}>At least {MIN_PASSWORD} characters.</Text>
            </>
          )}

          {stage === "verify" && (
            <>
              <Text style={styles.stageTitle}>Check your email</Text>
              <Text style={styles.hint}>
                We sent a 6-digit code to {email.trim().toLowerCase()}. Verifying is optional — you can keep
                using AvirLog and do it later in Settings.
              </Text>
              <TextInput
                testID="auth-verify-code-input"
                accessibilityLabel="6-digit code"
                style={styles.input}
                placeholder="6-digit code"
                placeholderTextColor={colors.onSurfaceTertiary}
                keyboardType="number-pad"
                maxLength={6}
                autoComplete="one-time-code"
                value={code}
                onChangeText={setCode}
                onSubmitEditing={submitVerify}
              />
            </>
          )}

          {info && (
            <Text testID="auth-info-text" style={styles.info}>
              {info}
            </Text>
          )}
          {error && (
            <Text testID="auth-error-text" accessibilityRole="alert" style={styles.error}>
              {error}
            </Text>
          )}

          <Pressable
            testID="auth-submit-button"
            accessibilityRole="button"
            accessibilityLabel={
              stage === "form"
                ? mode === "signin"
                  ? "Sign in"
                  : "Create account"
                : stage === "forgot"
                  ? "Send code"
                  : stage === "reset"
                    ? "Reset password"
                    : "Verify email"
            }
            onPress={
              stage === "form" ? submit : stage === "forgot" ? sendResetCode : stage === "reset" ? submitReset : submitVerify
            }
            disabled={submitting}
            style={[styles.submitBtn, submitting && { opacity: 0.7 }]}
          >
            {submitting ? (
              <ActivityIndicator color={colors.surface} />
            ) : (
              <Text style={styles.submitText}>
                {stage === "form"
                  ? mode === "signin"
                    ? "Sign in"
                    : "Create account"
                  : stage === "forgot"
                    ? "Send code"
                    : stage === "reset"
                      ? "Reset password"
                      : "Verify email"}
              </Text>
            )}
          </Pressable>

          {stage === "form" && mode === "signin" && (
            <Pressable
              testID="auth-forgot-button"
              accessibilityRole="button"
              accessibilityLabel="Forgot password"
              onPress={() => goStage("forgot")}
              style={styles.skipBtn}
            >
              <Text style={styles.skipText}>Forgot password?</Text>
            </Pressable>
          )}

          {stage === "reset" && (
            <Pressable
              testID="auth-reset-resend-button"
              accessibilityRole="button"
              accessibilityLabel="Send a new code"
              onPress={sendResetCode}
              disabled={submitting}
              style={styles.skipBtn}
            >
              <Text style={styles.skipText}>Send a new code</Text>
            </Pressable>
          )}

          {stage === "verify" && (
            <>
              <Pressable
                testID="auth-verify-resend-button"
                accessibilityRole="button"
                accessibilityLabel="Resend code"
                onPress={resend}
                style={styles.skipBtn}
              >
                <Text style={styles.skipText}>Resend code</Text>
              </Pressable>
              <Pressable
                testID="auth-verify-later-button"
                accessibilityRole="button"
                accessibilityLabel="Verify later"
                onPress={finishVerify}
                style={styles.skipBtn}
              >
                <Text style={styles.skipText}>Later</Text>
              </Pressable>
            </>
          )}

          {(stage === "forgot" || stage === "reset") && (
            <Pressable
              testID="auth-back-button"
              accessibilityRole="button"
              accessibilityLabel="Back to sign in"
              onPress={() => goStage("form")}
              style={styles.skipBtn}
            >
              <Text style={styles.skipText}>Back to sign in</Text>
            </Pressable>
          )}

          {stage === "form" && GOOGLE_SIGNIN_ENABLED && (
            <>
              <View style={styles.dividerRow}>
                <View style={styles.dividerLine} />
                <Text style={styles.dividerText}>or</Text>
                <View style={styles.dividerLine} />
              </View>

              <Pressable
                testID="auth-google-button"
                accessibilityRole="button"
                accessibilityLabel="Continue with Google"
                onPress={google}
                style={styles.googleBtn}
              >
                <Ionicons name="logo-google" size={18} color={colors.onSurface} />
                <Text style={styles.googleText}>Continue with Google</Text>
              </Pressable>
            </>
          )}

          {stage === "form" && (
            <Pressable
              testID="auth-skip-button"
              accessibilityRole="button"
              accessibilityLabel="Continue without an account"
              onPress={dismiss}
              style={styles.skipBtn}
            >
              <Text style={styles.skipText}>Continue without an account</Text>
            </Pressable>
          )}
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
  info: { fontFamily: fonts.medium, fontSize: 13, color: colors.onSurface },
  hint: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 19, color: colors.onSurfaceTertiary },
  stageTitle: { fontFamily: fonts.semibold, fontSize: 18, color: colors.onSurface },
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
