import { router } from "expo-router";
import { KeyboardAvoidingView, Platform, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, Txt } from "../src/components/ui";
import { useStore } from "../src/store/AppStore";

export default function Signup() {
  const { c } = useStore();
  const insets = useSafeAreaInsets();

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: c.bg }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: "center",
          paddingTop: insets.top + 24,
          paddingBottom: insets.bottom + 24,
          paddingHorizontal: 28,
        }}
      >
        <Txt s={28} w={650} ls={-0.04} center style={{ marginBottom: 10 }}>
          Sign-ups are temporarily paused
        </Txt>
        <Txt s={15} c={c.mu} center style={{ marginBottom: 24 }}>
          New account registration is currently unavailable. Existing users can still sign in.
        </Txt>
        <Button
          label="Back to sign in"
          onPress={() => router.replace("/")}
          bg={c.pr}
          color="#fff"
          style={{ marginTop: 6 }}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
