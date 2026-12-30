import { router } from "expo-router";
import { useEffect, useState } from "react";
import { StatusBar } from "expo-status-bar";
import { KeyboardAvoidingView, Linking, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import ModernSignIn, { GlassButton, GlassInput, SIGN_IN } from "../src/components/ModernSignIn";
import { Txt } from "../src/components/ui";
import { login } from "../src/features/auth/authService";
import { isAdministrator } from "../src/lib/admin";
import { apiErrorMessage } from "../src/services/api/client";
import { useStore } from "../src/store/AppStore";

export default function Login() {
  const {
    fixtureDataEnabled,
    session,
    sessionState,
    restoreSession,
    refreshAccountData,
  } = useStore();
  const insets = useSafeAreaInsets();
  const [lu, setLu] = useState(fixtureDataEnabled ? "aaron" : "");
  const [lp, setLp] = useState(fixtureDataEnabled ? "password" : "");
  const [mfaCode, setMfaCode] = useState("");
  const [err, setErr] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    restoreSession().catch((error: unknown) => setErr(apiErrorMessage(error)));
  }, [restoreSession]);

  useEffect(() => {
    if (!submitting && sessionState === "ready" && session?.userId) {
      if (isAdministrator(session)) {
        router.replace("/admin");
        return;
      }
      refreshAccountData()
        .catch((error: unknown) => setErr(apiErrorMessage(error)))
        .finally(() => router.replace("/(tabs)/home"));
    }
  }, [refreshAccountData, session, sessionState, submitting]);

  const doLogin = async () => {
    if (!lu.trim() || !lp) { setErr("Enter your username and password."); return; }
    const normalizedMfaCode = mfaCode.trim();
    if (normalizedMfaCode && !/^\d{6}$/.test(normalizedMfaCode)) {
      setErr("Administrator MFA code must be exactly six digits.");
      return;
    }
    setErr("");
    setSubmitting(true);
    try {
      await login({ username: lu.trim(), password: lp, mfaCode: normalizedMfaCode || undefined });
      const current = await restoreSession();
      if (!fixtureDataEnabled && !current?.userId) {
        throw new Error("The server did not return an authenticated session.");
      }
      if (isAdministrator(current)) {
        router.replace("/admin");
      } else {
        await refreshAccountData();
        router.replace("/(tabs)/home");
      }
    } catch (error) {
      setErr(apiErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };

  const busyLabel = submitting ? "Signing in…" : sessionState === "loading" ? "Checking session…" : "Sign in";

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: SIGN_IN.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      {/* This screen is always dark, so the status bar text is always light. */}
      <StatusBar style="light" />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          flexGrow: 1,
          alignItems: "center",
          justifyContent: "center",
          paddingTop: insets.top + 24,
          paddingBottom: insets.bottom + 24,
          paddingHorizontal: 20,
        }}
      >
        <ModernSignIn
          title="Pryzm"
          error={err}
          fields={
            <>
              <GlassInput
                value={lu}
                onChangeText={setLu}
                placeholder="Username"
                accessibilityLabel="Username"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="username"
                textContentType="username"
                returnKeyType="next"
              />
              <GlassInput
                value={lp}
                onChangeText={setLp}
                placeholder="Password"
                accessibilityLabel="Password"
                secureTextEntry
                autoComplete="current-password"
                textContentType="password"
                onSubmitEditing={doLogin}
              />
              <GlassInput
                value={mfaCode}
                onChangeText={(value) => setMfaCode(value.replace(/\D/g, "").slice(0, 6))}
                placeholder="Admin MFA code (if required)"
                accessibilityLabel="Administrator MFA code, if required"
                keyboardType="number-pad"
                inputMode="numeric"
                textContentType="oneTimeCode"
                autoComplete="one-time-code"
                maxLength={6}
                onSubmitEditing={doLogin}
              />
              <Txt
                s={13}
                c={SIGN_IN.muted}
                onPress={() => router.push("/forgot-password")}
                accessibilityRole="link"
                style={{ alignSelf: "flex-end", textDecorationLine: "underline" }}
              >
                Forgot username or password?
              </Txt>
            </>
          }
          actions={
            <>
              <GlassButton label={busyLabel} onPress={doLogin} disabled={submitting || sessionState === "loading"} />
              <Txt s={12} c={SIGN_IN.muted} center>New account registration is temporarily paused.</Txt>
            </>
          }
        />

        <View style={{ marginTop: 48, alignItems: "center", gap: 8, maxWidth: 384 }}>
          <Txt s={14} lh={1.5} c={SIGN_IN.muted} center>
            Turn your opinions into <Txt s={14} w={500} c={SIGN_IN.text}>ranked predictions</Txt> using virtual currency.
          </Txt>
          <Txt s={13} c={SIGN_IN.muted} center>
            Questions?{" "}
            <Txt
              s={13}
              c={SIGN_IN.text}
              accessibilityRole="link"
              onPress={() => Linking.openURL("mailto:pryzmcompany@gmail.com")}
              style={{ textDecorationLine: "underline" }}
            >
              pryzmcompany@gmail.com
            </Txt>
          </Txt>
          <Txt s={12} c={SIGN_IN.muted}>© 2026 Pryzm</Txt>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
