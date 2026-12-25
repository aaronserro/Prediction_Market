import { router } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ErrorBox, Field, inputStyle } from "../src/components/forms";
import { Button, Icon, Txt } from "../src/components/ui";
import { requestPasswordReset } from "../src/features/auth/authService";
import { apiErrorMessage } from "../src/services/api/client";
import { useStore } from "../src/store/AppStore";

export default function ForgotPassword() {
  const { c } = useStore();
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState("");
  const [err, setErr] = useState("");
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const submit = async () => {
    if (submitting) return;
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) { setErr("Enter a valid email address."); return; }
    setErr("");
    setSubmitting(true);
    try {
      await requestPasswordReset(email);
      setSent(true);
    } catch (error) {
      setErr(apiErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + 8, paddingBottom: insets.bottom + 24, paddingHorizontal: 28 }}>
        <Pressable accessibilityLabel="Back" onPress={() => router.back()} style={{ width: 40, height: 40, marginLeft: -10, marginBottom: 28, alignItems: "center", justifyContent: "center" }}>
          <Icon name="chevron-back" size={24} color={c.tx} />
        </Pressable>
        <Txt s={30} w={650} ls={-0.04} style={{ marginBottom: 6 }}>Reset your password</Txt>
        <Txt s={15} c={c.mu} style={{ marginBottom: 28 }}>We&apos;ll email you a link and remind you of your username.</Txt>
        {sent ? (
          <View style={{ gap: 18 }}>
            <Txt s={15} lh={1.5} c={c.tx2}>If an account uses {email.trim()}, a reset link is on its way. It expires in 30 minutes. Check your spam folder too.</Txt>
            <Button label="Back to sign in" onPress={() => router.back()} bg={c.pr} color="#fff" />
          </View>
        ) : (
          <View style={{ gap: 14 }}>
            <Field label="Email">
              <TextInput value={email} onChangeText={setEmail} placeholder="you@example.com" placeholderTextColor={c.mu} keyboardType="email-address" autoComplete="email" autoCapitalize="none" autoCorrect={false} onSubmitEditing={submit} style={inputStyle(c)} />
            </Field>
            {!!err && <ErrorBox msg={err} />}
            <Button label={submitting ? "Sending…" : "Email me a link"} onPress={submit} disabled={submitting} bg={c.pr} color="#fff" style={{ marginTop: 6 }} />
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
