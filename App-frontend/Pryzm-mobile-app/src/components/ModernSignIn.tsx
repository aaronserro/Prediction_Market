// The sign-in screen's look, ported to React Native from 21st.dev
// "Modern & Stunning sign in" (@preetsuthar17), which is a web/Tailwind component.
//
// Kept from the original: the near-black stage, the round logo, translucent
// inputs, the hairline divider and the pill-shaped button. The form sits
// directly on the background, without the original's card and shadow.
// Left out, because Pryzm doesn't have them: "Continue with Google", the
// "Sign up, it's free" link (registration is paused) and the stock avatars
// with a "thousands of users" line.
//
// This component only draws; the screen (app/index.tsx) owns the state and signs in.
import { Image } from "expo-image";
import { ReactNode, useState } from "react";
import { Pressable, TextInput, TextInputProps, View } from "react-native";
import { fontFamily, palettes } from "../theme";
import { Txt } from "./ui";

// The original's colours. The screen is always dark, whatever the app theme.
export const SIGN_IN = {
  bg: palettes.dark.bg,
  text: "#ffffff",
  muted: "#9ca3af",       // gray-400
  placeholder: "#d1d5db", // gray-300
  glass: "rgba(255,255,255,0.10)",
  glassPressed: "rgba(255,255,255,0.20)",
  ring: palettes.dark.pr, // Pryzm purple focus ring
  error: "#f87171",       // red-400
};

/** A translucent input that shows a purple ring while focused. */
export function GlassInput(props: TextInputProps) {
  const [focused, setFocused] = useState(false);
  return (
    <TextInput
      placeholderTextColor={SIGN_IN.placeholder}
      {...props}
      onFocus={(e) => { setFocused(true); props.onFocus?.(e); }}
      onBlur={(e) => { setFocused(false); props.onBlur?.(e); }}
      style={[
        {
          width: "100%",
          height: 48,
          paddingHorizontal: 20,
          borderRadius: 12,
          borderWidth: 2,
          borderColor: focused ? SIGN_IN.ring : "transparent",
          backgroundColor: SIGN_IN.glass,
          color: SIGN_IN.text,
          fontSize: 15,
          fontFamily: fontFamily(400),
        },
        props.style,
      ]}
    />
  );
}

/** The pill button: white at 10%, 20% while pressed. */
export function GlassButton({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => ({
        width: "100%",
        height: 48,
        borderRadius: 999,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: pressed ? SIGN_IN.glassPressed : SIGN_IN.glass,
        opacity: disabled ? 0.55 : 1,
      })}
    >
      <Txt s={15} w={500} c={SIGN_IN.text}>{label}</Txt>
    </Pressable>
  );
}

type Props = {
  title: string;
  /** The inputs (and any links between them). */
  fields: ReactNode;
  error?: string;
  /** Below the divider: the button and anything under it. */
  actions: ReactNode;
};

export default function ModernSignIn({ title, fields, error, actions }: Props) {
  return (
    <View style={{ width: "100%", maxWidth: 384, alignItems: "center" }}>
      <View
        style={{
          width: 48,
          height: 48,
          borderRadius: 24,
          backgroundColor: "rgba(255,255,255,0.20)",
          alignItems: "center",
          justifyContent: "center",
          marginBottom: 24,
          overflow: "hidden",
        }}
      >
        <Image source={require("../../assets/images/pryzm-prism.png")} style={{ width: 48, height: 48 }} contentFit="cover" accessible={false} />
      </View>
      <Txt s={24} w={600} c={SIGN_IN.text} center style={{ marginBottom: 24 }} accessibilityRole="header">
        {title}
      </Txt>
      <View style={{ width: "100%", gap: 16 }}>
        <View style={{ width: "100%", gap: 12 }}>
          {fields}
          {!!error && <Txt s={14} c={SIGN_IN.error} accessibilityLiveRegion="polite">{error}</Txt>}
        </View>
        <View style={{ height: 1, backgroundColor: "rgba(255,255,255,0.10)" }} />
        <View style={{ gap: 12 }}>{actions}</View>
      </View>
    </View>
  );
}
