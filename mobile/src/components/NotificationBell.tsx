import { useCallback, useEffect, useState } from "react";
import { Pressable, View, Text, StyleSheet, AppState } from "react-native";
import { router } from "expo-router";
import { Bell } from "lucide-react-native";
import { supabase } from "@/lib/supabase";
import { colors } from "@/lib/styles";
import { useAuth } from "@/lib/auth-context";

// Mirrors the web navbar's NotificationBell (src/components/layout/
// NotificationBell.tsx): same `notifications` table (migration 026),
// same 45s polling choice (no realtime subscription — see that
// migration's comment), just a header icon + badge here instead of a
// dropdown, since the full list lives on its own screen
// (app/notifications.tsx) rather than a popover — there's no room for
// one in a native header, and a dedicated screen is the more natural
// mobile pattern anyway.
const POLL_INTERVAL_MS = 45_000;

export default function NotificationBell() {
  const { session } = useAuth();
  const userId = session?.user?.id;
  const [unread, setUnread] = useState(0);

  const poll = useCallback(async () => {
    if (!userId) {
      setUnread(0);
      return;
    }
    const { count } = await supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .is("read_at", null);
    setUnread(count ?? 0);
  }, [userId]);

  useEffect(() => {
    // Deferred via setTimeout rather than called directly: poll() ends in
    // a setState, and calling that synchronously in an effect body (even
    // through an async function) trips react-hooks/set-state-in-effect —
    // deferring to the next tick breaks that synchronous chain.
    const kickoff = setTimeout(poll, 0);
    const interval = setInterval(poll, POLL_INTERVAL_MS);
    // Also refresh whenever the app comes back to the foreground, so the
    // badge doesn't sit stale while the app was backgrounded.
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") poll();
    });
    return () => {
      clearTimeout(kickoff);
      clearInterval(interval);
      sub.remove();
    };
  }, [poll]);

  if (!userId) return null;

  return (
    <Pressable
      onPress={() => router.push("/notifications")}
      hitSlop={10}
      style={{ marginEnd: 14, position: "relative" }}
      accessibilityLabel="Notifications"
    >
      <Bell color={colors.warmWhite} size={21} />
      {unread > 0 && (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{unread > 9 ? "9+" : unread}</Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  badge: {
    position: "absolute",
    top: -4,
    end: -6,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 3,
    backgroundColor: colors.gold,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: {
    color: colors.midnight,
    fontSize: 9,
    fontWeight: "700",
  },
});
