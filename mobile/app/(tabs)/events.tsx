import { useCallback, useState } from "react";
import { View, Text, FlatList, Pressable, ActivityIndicator } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { Plus, Calendar, MapPin } from "lucide-react-native";
import { useAccessState } from "@/lib/access";
import { supabase } from "@/lib/supabase";
import { styles, colors } from "@/lib/styles";
import type { SanatixEvent } from "@/lib/types";

const STATUS_COLOR: Record<string, string> = {
  published: colors.success,
  draft: colors.warning,
  cancelled: colors.danger,
  completed: colors.inkFaint,
};

export default function EventsList() {
  // Organizer/admin viewers keep the existing "your events" management
  // list below. Everyone else (a plain customer, or a signed-out
  // visitor) gets the attendee-facing discover list instead of an
  // AccessGate block — this tab is the one place in the app an
  // attendee could book and pay for a ticket (see mobile/app/discover
  // and mobile/app/bookings), so gating it entirely would mean the
  // Lite payment integration (web) had no mobile equivalent at all.
  const { status, profile } = useAccessState(["organizer", "admin"]);

  if (status === "loading") {
    return (
      <View style={[styles.screen, { alignItems: "center", justifyContent: "center" }]}>
        <ActivityIndicator color={colors.gold} />
      </View>
    );
  }

  if (status === "ok" && profile) {
    return <MyEventsList organizerId={profile.id} />;
  }

  return <DiscoverList />;
}

function MyEventsList({ organizerId }: { organizerId: string }) {
  const [events, setEvents] = useState<SanatixEvent[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const { data } = await supabase
      .from("events")
      .select("*")
      .eq("organizer_id", organizerId)
      .order("created_at", { ascending: false });
    setEvents((data ?? []) as SanatixEvent[]);
    setLoading(false);
  }, [organizerId]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (loading) {
    return (
      <View style={[styles.screen, { alignItems: "center", justifyContent: "center" }]}>
        <ActivityIndicator color={colors.gold} />
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <FlatList
        data={events}
        keyExtractor={(e) => e.id}
        contentContainerStyle={{ padding: 20, gap: 10 }}
        ListEmptyComponent={
          <View style={{ alignItems: "center", marginTop: 60 }}>
            <Text style={styles.subtle}>No events yet</Text>
          </View>
        }
        renderItem={({ item }) => (
          <Pressable style={styles.card} onPress={() => router.push(`/events/${item.id}`)}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 4 }}>
              <Text style={{ fontWeight: "700", color: colors.ink, flex: 1 }} numberOfLines={1}>
                {item.title_en}
              </Text>
              <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: `${STATUS_COLOR[item.status]}1A` }}>
                <Text style={{ fontSize: 11, fontWeight: "700", color: STATUS_COLOR[item.status] }}>{item.status}</Text>
              </View>
            </View>
            <Text style={styles.subtle}>{item.venue_city}</Text>
          </Pressable>
        )}
      />
      <Pressable
        style={{ position: "absolute", bottom: 24, right: 24, width: 54, height: 54, borderRadius: 27, backgroundColor: colors.gold, alignItems: "center", justifyContent: "center" }}
        onPress={() => router.push("/events/new")}
      >
        <Plus size={24} color={colors.midnight} />
      </Pressable>
    </View>
  );
}

// Attendee-facing browse list — any published event, newest-starting
// first. Mirrors the web app's public /events listing (src/app/[locale]/
// (main)/events/page.tsx) closely enough to feel like the same catalog,
// without pulling in that page's full filter/search UI for a first pass.
function DiscoverList() {
  const [events, setEvents] = useState<SanatixEvent[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const { data } = await supabase
      .from("events")
      .select("*")
      .eq("status", "published")
      .gte("starts_at", new Date().toISOString())
      .order("starts_at", { ascending: true })
      .limit(50);
    setEvents((data ?? []) as SanatixEvent[]);
    setLoading(false);
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (loading) {
    return (
      <View style={[styles.screen, { alignItems: "center", justifyContent: "center" }]}>
        <ActivityIndicator color={colors.gold} />
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <FlatList
        data={events}
        keyExtractor={(e) => e.id}
        contentContainerStyle={{ padding: 20, gap: 10 }}
        ListEmptyComponent={
          <View style={{ alignItems: "center", marginTop: 60 }}>
            <Text style={styles.subtle}>No upcoming events yet</Text>
          </View>
        }
        renderItem={({ item }) => (
          <Pressable style={styles.card} onPress={() => router.push(`/discover/${item.id}`)}>
            <Text style={{ fontWeight: "700", color: colors.ink, marginBottom: 6 }} numberOfLines={1}>
              {item.title_en}
            </Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 4 }}>
              <Calendar size={13} color={colors.inkFaint} />
              <Text style={styles.subtle}>{new Date(item.starts_at).toLocaleDateString()}</Text>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <MapPin size={13} color={colors.inkFaint} />
              <Text style={styles.subtle}>{item.venue_city}</Text>
            </View>
          </Pressable>
        )}
      />
    </View>
  );
}
