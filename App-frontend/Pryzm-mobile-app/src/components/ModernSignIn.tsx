// The sign-in screen's look, ported to React Native from 21st.dev
// "Modern & Stunning sign in" (@preetsuthar17), which is a web/Tailwind component.
//
// Kept from the original: the near-black stage, the centred glass card fading
// from a white tint into the background, the round logo, translucent inputs
// with a grey focus ring, the hairline divider and the pill-shaped button.
// Left out, because Pryzm doesn't have them: "Continue with Google", the
// "Sign up, it's free" link (registration is paused) and the stock avatars
// with a "thousands of users" line.
//
// This component only draws; the screen (app/index.tsx) owns the state and signs in.
import { Image } from "expo-image";
import { ReactNode, useState } from "react";
import { Pressable, TextInput, TextInputProps, View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { fontFamily } from "../theme";
import { Txt } from "./ui";

// The original's colours. The screen is always dark, whatever the app theme.
export const SIGN_IN = {
  bg: "#121212",
  text: "#ffffff",
  muted: "#9ca3af",       // gray-400
  placeholder: "#d1d5db", // gray-300
  glass: "rgba(255,255,255,0.10)",
  glassPressed: "rgba(255,255,255,0.20)",
  ring: "#9ca3af",        // gray-400 focus ring
  error: "#f87171",       // red-400
};

/** The glass card: a white tint on the left fading into the background on the right. */
function GlassCard({ children }: { children: ReactNode }) {
  return (
    <View
      style={{
        width: "100%",
        maxWidth: 384,
        borderRadius: 24,
        overflow: "hidden",
        padding: 32,
        alignItems: "center",
        shadowColor: "#000",
        shadowOpacity: 0.5,
        shadowRadius: 30,
        shadowOffset: { width: 0, height: 20 },
        elevation: 12,
        backgroundColor: SIGN_IN.bg,
      }}
    >
      <Svg style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} width="100%" height="100%">
        <Defs>
          <LinearGradient id="signin-glass" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#ffffff" stopOpacity={0.0625} />
            <Stop offset="1" stopColor={SIGN_IN.bg} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#signin-glass)" />
      </Svg>
      {children}
    </View>
  );
}

/** A translucent input that shows a grey ring while focused. */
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
    <GlassCard>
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
    </GlassCard>
  );
}
