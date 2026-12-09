import { useState } from "react";
import { View, Text, TextInput, Pressable, ActivityIndicator, KeyboardAvoidingView, Platform } from "react-native";
import { router } from "expo-router";
import { supabase } from "@/lib/supabase";
import { styles, colors } from "@/lib/styles";

// Reuses the exact same Supabase auth project as sanatix.net and the
// consumer app — an organizer's web account works here too. The role
// gate itself lives in index.tsx (after login we check profiles.role).
export default function LoginScreen() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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
    router.replace("/");
  }

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Pressable
        style={{ position: "absolute", top: 56, right: 20, zIndex: 1 }}
        onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
      >
        <Text style={{ color: colors.inkFaint, fontWeight: "600" }}>Close</Text>
      </Pressable>
      <View style={{ padding: 24, justifyContent: "center", flex: 1 }}>
        <Text style={styles.h1}>Sanatix Organizer</Text>
        <Text style={[styles.subtle, { marginBottom: 24 }]}>
          Log in with your organizer account
        </Text>

        <TextInput
          style={styles.input}
          placeholder="Email"
          placeholderTextColor={colors.inkFaint}
          autoCapitalize="none"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
        />
        <TextInput
          style={[styles.input, { marginTop: 10 }]}
          placeholder="Password"
          placeholderTextColor={colors.inkFaint}
          secureTextEntry
          value={password}
          onChangeText={setPassword}
        />

        {errorMsg && <Text style={styles.errorText}>{errorMsg}</Text>}

        <Pressable
          style={[styles.goldButton, { marginTop: 18 }, loading && styles.disabled]}
          onPress={handleLogin}
          disabled={loading}
        >
          {loading ? <ActivityIndicator color={colors.midnight} /> : <Text style={styles.goldButtonText}>Log in</Text>}
        </Pressable>

        <Pressable style={{ marginTop: 14, alignItems: "center" }} onPress={() => router.push("/forgot-password")}>
          <Text style={{ color: colors.gold, fontSize: 13, fontWeight: "600" }}>Forgot password?</Text>
        </Pressable>

        <Pressable style={{ marginTop: 18, alignItems: "center" }} onPress={() => router.push("/register")}>
          <Text style={{ color: colors.inkFaint, fontSize: 13 }}>
            New to Sanatix? <Text style={{ color: colors.gold, fontWeight: "600" }}>Register now</Text>
          </Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}
