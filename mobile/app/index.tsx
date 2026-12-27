import { useEffect, useState } from "react";
import { View, Text, Pressable, ActivityIndicator, Image } from "react-native";
import { router } from "expo-router";
import { useAuth } from "@/lib/auth-context";
import { continueAsGuest } from "@/lib/guest";
import { styles, colors } from "@/lib/styles";

// Mirrors the web app's guest-mode login page: a signed-in session goes
// straight to /parties same as before, but a signed-out visitor now lands
// on a real home screen with a "Browse without login" option instead of
// being forced to /login immediately — matching sanatix.net, where
// continueAsGuest() (supabase.auth.signInAnonymously()) lets a visitor
// browse and book before ever creating an account.
export default function IndexRoute() {
  const { session, loading } = useAuth();
  const [guestLoading, setGuestLoading] = useState(false);

  useEffect(() => {
    if (loading) return;
    if (session) router.replace("/parties");
  }, [loading, session]);

  async function handleGuest() {
    setGuestLoading(true);
    const { error } = await continueAsGuest();
    setGuestLoading(false);
    if (error) return;
    router.replace("/(tabs)/events");
  }

  if (loading || session) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#0F0F14" }}>
        <ActivityIndicator color="#C8973A" />
      </View>
    );
  }

  return (
    <View style={[styles.screen, { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 }]}>
      <Image
        source={require("../assets/icon.png")}
        style={{ width: 88, height: 88, borderRadius: 20, marginBottom: 20 }}
        resizeMode="contain"
      />
      <Text style={[styles.h1, { textAlign: "center" }]}>Welcome to Sanatix</Text>
      <Text style={[styles.subtle, { textAlign: "center", marginTop: 8, marginBottom: 32 }]}>
        Discover and book events, or plan your own party
      </Text>

      <Pressable style={[styles.goldButton, { width: "100%" }]} onPress={() => router.push("/login")}>
        <Text style={styles.goldButtonText}>Log in</Text>
      </Pressable>

      <Pressable style={{ marginTop: 14, alignItems: "center" }} onPress={() => router.push("/register")}>
        <Text style={{ color: colors.inkFaint, fontSize: 13 }}>
          Don&apos;t have an account? <Text style={{ color: colors.gold, fontWeight: "600" }}>Sign up</Text>
        </Text>
      </Pressable>

      <Pressable
        style={[styles.outlineButton, { width: "100%", marginTop: 28 }, guestLoading && styles.disabled]}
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
  );
}
