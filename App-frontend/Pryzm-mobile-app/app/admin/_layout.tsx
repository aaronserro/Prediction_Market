import { Redirect, Stack } from "expo-router";
import { useEffect } from "react";
import { View } from "react-native";
import { LoadingState } from "../../src/components/ui";
import { isAdministrator } from "../../src/lib/admin";
import { useStore } from "../../src/store/AppStore";

export default function AdminLayout() {
  const { c, session, sessionState, restoreSession } = useStore();

  useEffect(() => {
    if (sessionState === "idle") {
      void restoreSession();
    }
  }, [restoreSession, sessionState]);

  if (sessionState === "idle" || sessionState === "loading") {
    return (
      <View style={{ flex: 1, justifyContent: "center", backgroundColor: c.bg }}>
        <LoadingState label="Checking administrator access…" />
      </View>
    );
  }

  if (!session) return <Redirect href="/" />;
  if (!isAdministrator(session)) return <Redirect href="/(tabs)/home" />;

  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }} />;
}
