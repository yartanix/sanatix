import { useState } from "react";
import { View, Text, TextInput, Pressable, ActivityIndicator, KeyboardAvoidingView, Platform } from "react-native";
import { router } from "expo-router";
import { supabase } from "@/lib/supabase";
import { continueAsGuest } from "@/lib/guest";
import { styles, colors } from "@/lib/styles";

// Reuses the exact same Supabase auth project as sanatix.net — an
// account created on the web works here, and vice versa.
export default function LoginScreen() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [guestLoading, setGuestLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleGuest() {
    setGuestLoading(true);
    const { error } = await continueAsGuest();
    setGuestLoading(false);
    if (error) {
      setErrorMsg(error.message);
      return;
    }
    router.replace("/(tabs)/events");
  }

  async function handleLogin() {
    if (!email.trim() || !password) return;
    setLoading(true);
    setErrorMsg(null);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setLoading(false);
    if (error) {
      setErrorMsg(error.message);
      return;
    }
    router.replace("/parties");
  }

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={{ padding: 24, justifyContent: "center", flex: 1 }}>
        <Text style={styles.h1}>Log in to Sanatix</Text>
        <Text style={[styles.subtle, { marginBottom: 24 }]}>
          Use the same account you use on sanatix.net
        </Text>

        <TextInput
          style={styles.input}
          placeholder="Email"
          accessibilityLabel="Email"
          placeholderTextColor={colors.inkFaint}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          // "username", not "email": that's the value password managers
          // pair with a saved password.
          autoComplete="username"
          textContentType="username"
          returnKeyType="next"
          value={email}
          onChangeText={setEmail}
        />
        <TextInput
          style={[styles.input, { marginTop: 10 }]}
          placeholder="Password"
          accessibilityLabel="Password"
          placeholderTextColor={colors.inkFaint}
          secureTextEntry
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="done"
          value={password}
          onChangeText={setPassword}
        />

        {errorMsg && <Text style={styles.errorText}>{errorMsg}</Text>}

        <Pressable
          style={[styles.goldButton, { marginTop: 18 }, (loading || !email || !password) && styles.disabled]}
          onPress={handleLogin}
          disabled={loading || !email || !password}
        >
          {loading ? <ActivityIndicator color={colors.midnight} /> : <Text style={styles.goldButtonText}>Log in</Text>}
        </Pressable>

        <Pressable style={{ marginTop: 16, alignItems: "center" }} onPress={() => router.push("/forgot-password")}>
          <Text style={{ color: colors.gold, fontSize: 13, fontWeight: "600" }}>Forgot password?</Text>
        </Pressable>

        <Pressable style={{ marginTop: 20, alignItems: "center" }} onPress={() => router.push("/register")}>
          <Text style={{ color: colors.inkFaint, fontSize: 13 }}>
            Don&apos;t have an account? <Text style={{ color: colors.gold, fontWeight: "600" }}>Sign up</Text>
          </Text>
        </Pressable>

        <Pressable
          style={[styles.outlineButton, { marginTop: 24 }, guestLoading && styles.disabled]}
          onPress={handleGuest}
          disabled={guestLoading}
          accessibilityRole="button"
          accessibilityLabel="Continue as Guest"
        >
          {guestLoading ? (
            <ActivityIndicator color={colors.gold} />
          ) : (
            <Text style={styles.outlineButtonText}>Browse without logging in</Text>
          )}
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}
