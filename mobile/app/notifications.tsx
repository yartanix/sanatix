import { useCallback, useState } from "react";
import { View, Text, FlatList, Pressable, ActivityIndicator, RefreshControl } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { supabase } from "@/lib/supabase";
import { styles, colors } from "@/lib/styles";
import { useAuth } from "@/lib/auth-context";
import type { NotificationRow } from "@/lib/types";

const PAGE_SIZE = 30;

// Where a notification's data points, so tapping one is useful rather
// than just dismissing it. Keyed by the same `type` strings the server
// writes (src/lib/notifications/notify-user.ts call sites) — mirrors the
// web navbar bell's hrefFor(), adapted to this app's own routes. A couple
// of types (event_vendor_invitation, event_vendor_offer_decision,
// vendor_inquiry_response) have no dedicated screen in this consumer app
// yet, so they fall through to the Events tab rather than a 404.
function routeFor(n: NotificationRow): string {
  const eventId = n.data?.eventId as string | undefined;
  switch (n.type) {
    case "favorite_event_reminder":
      return eventId ? `/events/${eventId}` : "/(tabs)/events";
    case "event_vendor_invitation":
    case "event_vendor_offer_decision":
      return eventId ? `/events/${eventId}` : "/(tabs)/events";
    default:
      return "/(tabs)/events";
  }
}

export default function NotificationsScreen() {
  const { session } = useAuth();
  const userId = session?.user?.id;
  const [items, setItems] = useState<NotificationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!userId) {
      setItems([]);
      setLoading(false);
      return;
    }
    const { data } = await supabase
      .from("notifications")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(PAGE_SIZE);
    setItems((data ?? []) as NotificationRow[]);
    setLoading(false);
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      load();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [userId])
  );

  async function onRefresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  async function markRead(n: NotificationRow) {
    if (n.read_at) return;
    setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, read_at: new Date().toISOString() } : x)));
    await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", n.id);
  }

  async function markAllRead() {
    setItems((prev) => prev.map((x) => ({ ...x, read_at: x.read_at ?? new Date().toISOString() })));
    await supabase.rpc("mark_all_notifications_read");
  }

  const hasUnread = items.some((n) => !n.read_at);

  if (loading) {
    return (
      <View style={[styles.screen, { alignItems: "center", justifyContent: "center" }]}>
        <ActivityIndicator color={colors.gold} />
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      {hasUnread && (
        <Pressable onPress={markAllRead} style={{ alignSelf: "flex-end", paddingHorizontal: 16, paddingTop: 12 }}>
          <Text style={{ color: colors.gold, fontSize: 13, fontWeight: "600" }}>Mark all read</Text>
        </Pressable>
      )}
      <FlatList
        data={items}
        keyExtractor={(n) => n.id}
        contentContainerStyle={{ padding: 16, paddingTop: hasUnread ? 8 : 16 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.gold} />}
        ListEmptyComponent={
          <Text style={[styles.subtle, { textAlign: "center", marginTop: 48 }]}>No notifications yet</Text>
        }
        renderItem={({ item }) => (
          <Pressable
            onPress={() => {
              markRead(item);
              router.push(routeFor(item) as Parameters<typeof router.push>[0]);
            }}
            style={{
              flexDirection: "row",
              gap: 8,
              paddingVertical: 12,
              paddingHorizontal: 14,
              borderRadius: 14,
              backgroundColor: item.read_at ? colors.cardBg : "#FBF4E6",
              borderWidth: 1,
              borderColor: colors.border,
              marginBottom: 10,
            }}
          >
            {!item.read_at && (
              <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: colors.gold, marginTop: 6 }} />
            )}
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, fontWeight: "700", color: colors.ink }}>{item.title}</Text>
              <Text style={[styles.subtle, { marginTop: 2 }]} numberOfLines={2}>
                {item.body}
              </Text>
            </View>
          </Pressable>
        )}
      />
    </View>
  );
}
