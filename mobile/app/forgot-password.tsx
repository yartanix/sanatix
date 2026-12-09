import { useState } from "react";
import { View, Text, TextInput, Pressable, ActivityIndicator, KeyboardAvoidingView, Platform } from "react-native";
import { router } from "expo-router";
import { supabase, SITE_URL } from "@/lib/supabase";
import { styles, colors } from "@/lib/styles";

// There's no in-app "set a new password" screen -- the emailed link
// finishes on the web, same place the website's own /forgot-password
// page sends it (src/app/[locale]/(auth)/forgot-password/page.tsx ->
// /auth/callback -> /reset-password). That page already exists and
// works; this screen just gets the email sent from inside the app,
// since a logged-out user here has no other way to request one.
export default function ForgotPasswordScreen() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleSubmit() {
    if (!email.trim()) return;
    setLoading(true);
    setErrorMsg(null);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${SITE_URL}/auth/callback?next=/en/reset-password`,
    });
    setLoading(false);
    if (error) {
      setErrorMsg(error.message);
      return;
    }
    // Same message whether or not the address has an account, so this
    // screen can't be used to find out who is registered.
    setSent(true);
  }

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <View style={{ padding: 24, justifyContent: "center", flex: 1 }}>
        <Text style={styles.h1}>Reset your password</Text>
        <Text style={[styles.subtle, { marginBottom: 24 }]}>
          Enter your account email and we&apos;ll send you a link to set a new password.
        </Text>

        {sent ? (
          <Text style={{ color: colors.success, fontSize: 14, lineHeight: 20 }}>
            If that email has an account, a reset link is on its way. Open it on your
            phone or computer to finish — then come back here and log in.
          </Text>
        ) : (
          <>
            <TextInput
              style={styles.input}
              placeholder="Email"
              accessibilityLabel="Email"
              placeholderTextColor={colors.inkFaint}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              autoComplete="username"
              textContentType="username"
              returnKeyType="send"
              value={email}
              onChangeText={setEmail}
              onSubmitEditing={handleSubmit}
            />

            {errorMsg && <Text style={styles.errorText}>{errorMsg}</Text>}

            <Pressable
              style={[styles.goldButton, { marginTop: 18 }, (loading || !email.trim()) && styles.disabled]}
              onPress={handleSubmit}
              disabled={loading || !email.trim()}
            >
              {loading ? (
                <ActivityIndicator color={colors.midnight} />
              ) : (
                <Text style={styles.goldButtonText}>Send reset link</Text>
              )}
            </Pressable>
          </>
        )}

        <Pressable style={{ marginTop: 20, alignItems: "center" }} onPress={() => router.back()}>
          <Text style={{ color: colors.inkFaint, fontSize: 13 }}>
            Back to <Text style={{ color: colors.gold, fontWeight: "600" }}>log in</Text>
          </Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}
