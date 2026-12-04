import { useCallback, useMemo, useState } from "react";
import { View, Text, Pressable, ActivityIndicator, FlatList } from "react-native";
import { useFocusEffect } from "expo-router";
import { CalendarDays, MapPin, CalendarPlus } from "lucide-react-native";
import { useAccessState } from "@/lib/access";
import { AccessGate } from "@/components/AccessGate";
import { supabase } from "@/lib/supabase";
import { styles, colors } from "@/lib/styles";
import { addEventToCalendar } from "@/lib/calendar";
import type { EventVendorInvitation } from "@/lib/types";

type Tab = "ongoing" | "past";

// Events this vendor is confirmed for — an accepted invitation (migration
// 030, respond_to_vendor_offer). Split into Ongoing (hasn't ended yet) and
// Past (already over) by the event's own starts_at/ends_at, same split the
// web app uses for "Plan a Party"'s date range.
export default function EventsScreen() {
  const { status, profile } = useAccessState(["supplier", "admin"]);
  const [invitations, setInvitations] = useState<EventVendorInvitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>("ongoing");

  const load = useCallback(async () => {
    if (status !== "ok" || !profile) return;
    const { data: vendors } = await supabase.from("vendors").select("id").eq("owner_id", profile.id);
    const ids = (vendors ?? []).map((v) => v.id);
    if (ids.length === 0) {
      setInvitations([]);
      setLoading(false);
      return;
    }
    const { data } = await supabase
      .from("event_vendor_invitations")
      .select(
        "*, events(id, title_ar, title_en, cover_image, venue_name, venue_city, starts_at, ends_at, category), parties(id, title, cover_image, location_name, starts_at, ends_at)"
      )
      .in("vendor_id", ids)
      .eq("status", "accepted")
      .order("created_at", { ascending: false });
    setInvitations(((data ?? []) as EventVendorInvitation[]).filter((i) => i.events || i.parties));
    setLoading(false);
  }, [status, profile]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  // react-hooks/purity (new in this eslint-config-expo version) flags any
  // Date.now() read during render as impure, in case React Compiler is ever
  // adopted — this app doesn't use the compiler, and reading the time once
  // per render to split "ongoing vs. past" is intentional and harmless here.
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now();
  const { ongoing, past } = useMemo(() => {
    const ongoingList: EventVendorInvitation[] = [];
    const pastList: EventVendorInvitation[] = [];
    for (const inv of invitations) {
      const endsRaw = inv.events?.ends_at ?? inv.parties?.ends_at ?? null;
      const ends = endsRaw ? new Date(endsRaw).getTime() : null;
      const isPast = ends !== null && ends < now;
      (isPast ? pastList : ongoingList).push(inv);
    }
    return { ongoing: ongoingList, past: pastList };
  }, [invitations, now]);

  if (status !== "ok") {
    return <AccessGate status={status} roleLabel="vendor" feature="your events" />;
  }

  if (loading) {
    return (
      <View style={[styles.screen, { alignItems: "center", justifyContent: "center" }]}>
        <ActivityIndicator color={colors.gold} />
      </View>
    );
  }

  const list = tab === "ongoing" ? ongoing : past;

  return (
    <View style={styles.screen}>
      <View style={{ flexDirection: "row", gap: 8, padding: 20, paddingBottom: 8 }}>
        {(["ongoing", "past"] as Tab[]).map((t) => (
          <Pressable
            key={t}
            onPress={() => setTab(t)}
            style={{
              flex: 1, paddingVertical: 10, borderRadius: 12, alignItems: "center",
              backgroundColor: tab === t ? colors.midnight : "#fff",
              borderWidth: 1, borderColor: colors.border,
            }}
          >
            <Text style={{ fontSize: 13, fontWeight: "700", color: tab === t ? colors.warmWhite : colors.inkFaint }}>
              {t === "ongoing" ? `Ongoing & Upcoming (${ongoing.length})` : `Past (${past.length})`}
            </Text>
          </Pressable>
        ))}
      </View>

      <FlatList
        data={list}
        keyExtractor={(i) => i.id}
        contentContainerStyle={{ padding: 20, paddingTop: 8, gap: 12 }}
        ListEmptyComponent={
          <Text style={[styles.subtle, { textAlign: "center", marginTop: 40 }]}>
            {tab === "ongoing" ? "No upcoming events yet" : "No past events yet"}
          </Text>
        }
        renderItem={({ item }) => {
          const event = item.events;
          const party = item.parties;
          const title = event?.title_en ?? party?.title ?? "Event";
          const startsAt = event?.starts_at ?? party?.starts_at ?? null;
          const endsAt = event?.ends_at ?? party?.ends_at ?? null;
          const place = event ? (event.venue_name ?? event.venue_city) : party?.location_name;
          return (
            <View style={styles.card}>
              <Text style={{ fontWeight: "700", color: colors.ink }}>{title}</Text>
              <View style={{ marginTop: 6, gap: 2 }}>
                {startsAt && (
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                    <CalendarDays size={12} color={colors.inkFaint} />
                    <Text style={styles.subtle}>{new Date(startsAt).toLocaleString()}</Text>
                  </View>
                )}
                {place && (
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                    <MapPin size={12} color={colors.inkFaint} />
                    <Text style={styles.subtle}>{place}</Text>
                  </View>
                )}
              </View>
              {item.offer_amount != null && (
                <Text style={{ marginTop: 8, fontSize: 12, fontWeight: "600", color: colors.gold }}>
                  Confirmed at {item.offer_amount} {item.offer_currency}
                </Text>
              )}
              {tab === "ongoing" && startsAt && (
                <Pressable
                  style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 10 }}
                  onPress={() =>
                    addEventToCalendar({
                      title,
                      startsAt,
                      endsAt,
                      notes: place ?? undefined,
                    })
                  }
                >
                  <CalendarPlus size={14} color={colors.gold} />
                  <Text style={{ fontSize: 12, fontWeight: "600", color: colors.gold }}>Add to calendar</Text>
                </Pressable>
              )}
            </View>
          );
        }}
      />
    </View>
  );
}
