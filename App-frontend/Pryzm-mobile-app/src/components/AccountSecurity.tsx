import { useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { changePassword, resendVerification } from "../features/auth/authService";
import { apiErrorMessage } from "../services/api/client";
import { useStore } from "../store/AppStore";
import { ErrorBox, Field, inputStyle } from "./forms";
import { Button, Txt } from "./ui";

const row = { flexDirection: "row", alignItems: "center", gap: 12 } as const;

export function EmailVerificationRow() {
  const { c, session, flash } = useStore();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  if (!session?.email) return null;

  const resend = async () => {
    if (busy) return;
    setErr("");
    setBusy(true);
    try {
      await resendVerification();
      flash("Confirmation link sent");
    } catch (error) {
      setErr(apiErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ paddingVertical: 12, paddingHorizontal: 14, gap: 10, borderBottomWidth: 1, borderBottomColor: c.bd }}>
      <View style={row}>
        <View style={{ flex: 1 }}>
          <Txt s={14.5} w={550}>Email</Txt>
          <Txt s={12} c={c.mu} style={{ marginTop: 1 }}>{session.email}</Txt>
        </View>
        {session.emailVerified
          ? <Txt s={13} w={600} c={c.yes}>Verified</Txt>
          : <Pressable onPress={resend} disabled={busy} hitSlop={10}><Txt s={13} w={600} c={c.pr}>{busy ? "Sending…" : "Send link"}</Txt></Pressable>}
      </View>
      {!!err && <ErrorBox msg={err} />}
    </View>
  );
}

export function ChangePasswordRow() {
  const { c, flash } = useStore();
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const reset = (show: boolean) => {
    setOpen(show);
    setCurrent("");
    setNext("");
    setConfirm("");
    setErr("");
  };

  const save = async () => {
    if (busy) return;
    const problem = !current ? "Enter your current password."
      : next.length < 10 ? "New password must be at least 10 characters."
      : next !== confirm ? "New passwords don't match." : "";
    if (problem) { setErr(problem); return; }
    setErr("");
    setBusy(true);
    try {
      await changePassword(current, next);
      reset(false);
      flash("Password changed");
    } catch (error) {
      setErr(apiErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const field = (label: string, value: string, onChange: (v: string) => void, isNew: boolean) => (
    <Field label={label}>
      <TextInput value={value} onChangeText={onChange} secureTextEntry autoCapitalize="none" maxLength={isNew ? 72 : 128} textContentType={isNew ? "newPassword" : "password"} autoComplete={isNew ? "new-password" : "current-password"} style={inputStyle(c)} />
    </Field>
  );

  return (
    <View style={{ paddingVertical: 12, paddingHorizontal: 14, gap: 14 }}>
      <View style={row}>
        <View style={{ flex: 1 }}>
          <Txt s={14.5} w={550}>Password</Txt>
          <Txt s={12} c={c.mu} style={{ marginTop: 1 }}>Changing it signs you out on your other devices</Txt>
        </View>
        <Pressable onPress={() => reset(!open)} hitSlop={10}><Txt s={13} w={600} c={c.pr}>{open ? "Cancel" : "Change"}</Txt></Pressable>
      </View>
      {open && (
        <>
          {field("Current password", current, setCurrent, false)}
          {field("New password", next, setNext, true)}
          {field("Confirm new password", confirm, setConfirm, true)}
          {!!err && <ErrorBox msg={err} />}
          <Button label={busy ? "Saving…" : "Save password"} onPress={save} disabled={busy} bg={c.pr} color="#fff" />
        </>
      )}
    </View>
  );
}
