import { useCallback, useState } from "react";
import { View, Text, TextInput, Pressable, ActivityIndicator, FlatList } from "react-native";
import { useFocusEffect } from "expo-router";
import { Send, X, CalendarDays, MapPin } from "lucide-react-native";
import { useAccessState } from "@/lib/access";
import { AccessGate } from "@/components/AccessGate";
import { supabase } from "@/lib/supabase";
import { styles, colors } from "@/lib/styles";
import type { EventVendorInvitation } from "@/lib/types";

const CURRENCIES = ["SAR", "AED", "KWD", "QAR"] as const;

const STATUS_LABEL: Record<string, string> = {
  invited: "Awaiting your offer",
  offer_submitted: "Offer submitted",
  declined: "Declined",
  withdrawn: "Withdrawn",
};

// Organizer-initiated invitations to submit a priced offer for an event
// (migration 030) — distinct from vendor_inquiries ("Inquiries" tab),
// which are unsolicited customer questions with no event or offer. An
// accepted invitation moves off this screen and onto the "Events" tab.
export default function InvitationsScreen() {
  const { status, profile } = useAccessState(["supplier", "admin"]);
  const [invitations, setInvitations] = useState<EventVendorInvitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [drafts, setDrafts] = useState<Record<string, { amount: string; currency: string; message: string }>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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
      .in("status", ["invited", "offer_submitted", "declined", "withdrawn"])
      .order("created_at", { ascending: false });
    setInvitations((data ?? []) as EventVendorInvitation[]);
    setLoading(false);
  }, [status, profile]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  function draftFor(id: string) {
    return drafts[id] ?? { amount: "", currency: "SAR", message: "" };
  }

  async function submitOffer(invitationId: string) {
    const d = draftFor(invitationId);
    const amount = parseFloat(d.amount);
    if (!amount || amount <= 0) {
      setError("Enter a valid offer amount");
      return;
    }
    setBusy(invitationId);
    setError(null);
    const { error: rpcError } = await supabase.rpc("submit_vendor_offer", {
      p_invitation_id: invitationId,
      p_amount: amount,
      p_currency: d.currency,
      p_message: d.message || null,
    });
    setBusy(null);
    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    load();
  }

  async function decline(invitationId: string) {
    setBusy(invitationId);
    setError(null);
    const { error: rpcError } = await supabase.rpc("decline_vendor_invitation", { p_invitation_id: invitationId });
    setBusy(null);
    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    load();
  }

  async function withdraw(invitationId: string) {
    setBusy(invitationId);
    setError(null);
    const { error: rpcError } = await supabase.rpc("withdraw_vendor_offer", { p_invitation_id: invitationId });
    setBusy(null);
    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    load();
  }

  if (status !== "ok") {
    return <AccessGate status={status} roleLabel="vendor" feature="your invitations" />;
  }

  if (loading) {
    return (
      <View style={[styles.screen, { alignItems: "center", justifyContent: "center" }]}>
        <ActivityIndicator color={colors.gold} />
      </View>
    );
  }

  return (
    <FlatList
      style={styles.screen}
      data={invitations}
      keyExtractor={(i) => i.id}
      contentContainerStyle={{ padding: 20, gap: 12 }}
      // RN 0.88's FlatList no longer accepts `null` here (only
      // ComponentType | ReactElement | undefined) — `undefined` renders
      // nothing, same as `null` did.
      ListHeaderComponent={error ? <Text style={styles.errorText}>{error}</Text> : undefined}
      ListEmptyComponent={
        <Text style={[styles.subtle, { textAlign: "center", marginTop: 60 }]}>No invitations yet</Text>
      }
      renderItem={({ item }) => {
        const event = item.events;
        const party = item.parties;
        const title = event?.title_en ?? party?.title ?? "Event";
        const startsAt = event?.starts_at ?? party?.starts_at;
        const place = event ? (event.venue_name ?? event.venue_city) : party?.location_name;
        const d = draftFor(item.id);
        return (
          <View style={styles.card}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" }}>
              <Text style={{ fontWeight: "700", color: colors.ink, flex: 1 }}>{title}</Text>
              <View
                style={{
                  paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999,
                  backgroundColor: item.status === "invited" ? `${colors.gold}22` : item.status === "offer_submitted" ? "#3B82F61A" : "#0000000D",
                }}
              >
                <Text
                  style={{
                    fontSize: 10, fontWeight: "700",
                    color: item.status === "invited" ? colors.gold : item.status === "offer_submitted" ? "#2563EB" : colors.inkFaint,
                  }}
                >
                  {(STATUS_LABEL[item.status] ?? item.status).toUpperCase()}
                </Text>
              </View>
            </View>

            {(event || party) && (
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
            )}

            {item.message && (
              <Text style={{ color: colors.ink, marginTop: 8, fontSize: 13, fontStyle: "italic" }}>“{item.message}”</Text>
            )}

            {item.status === "invited" && (
              <View style={{ marginTop: 12, gap: 8 }}>
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <TextInput
                    style={[styles.input, { flex: 1, paddingVertical: 9 }]}
                    placeholder="Offer amount"
                    placeholderTextColor={colors.inkFaint}
                    keyboardType="decimal-pad"
                    value={d.amount}
                    onChangeText={(v) => setDrafts((p) => ({ ...p, [item.id]: { ...d, amount: v } }))}
                  />
                  <View style={{ flexDirection: "row", gap: 4 }}>
                    {CURRENCIES.map((c) => (
                      <Pressable
                        key={c}
                        onPress={() => setDrafts((p) => ({ ...p, [item.id]: { ...d, currency: c } }))}
                        style={{
                          paddingHorizontal: 10, paddingVertical: 9, borderRadius: 10,
                          backgroundColor: d.currency === c ? colors.midnight : "#fff",
                          borderWidth: 1, borderColor: colors.border,
                        }}
                      >
                        <Text style={{ fontSize: 11, fontWeight: "700", color: d.currency === c ? colors.warmWhite : colors.inkFaint }}>{c}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
                <TextInput
                  style={[styles.input, { paddingVertical: 9 }]}
                  placeholder="Add a note (optional)"
                  placeholderTextColor={colors.inkFaint}
                  value={d.message}
                  onChangeText={(v) => setDrafts((p) => ({ ...p, [item.id]: { ...d, message: v } }))}
                />
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <Pressable
                    style={[styles.goldButton, { flex: 1, flexDirection: "row", gap: 6, paddingVertical: 11 }]}
                    onPress={() => submitOffer(item.id)}
                    disabled={busy === item.id}
                  >
                    {busy === item.id ? <ActivityIndicator color={colors.midnight} /> : <Send size={14} color={colors.midnight} />}
                    <Text style={styles.goldButtonText}>Submit offer</Text>
                  </Pressable>
                  <Pressable
                    style={{ width: 44, alignItems: "center", justifyContent: "center", borderRadius: 12, borderWidth: 1, borderColor: colors.border }}
                    onPress={() => decline(item.id)}
                    disabled={busy === item.id}
                  >
                    <X size={16} color={colors.inkFaint} />
                  </Pressable>
                </View>
              </View>
            )}

            {item.status === "offer_submitted" && (
              <View style={{ marginTop: 10 }}>
                <Text style={{ fontWeight: "700", color: colors.ink }}>
                  Your offer: {item.offer_amount} {item.offer_currency}
                </Text>
                {item.offer_message && <Text style={styles.subtle}>{item.offer_message}</Text>}
                <Pressable style={{ marginTop: 10 }} onPress={() => withdraw(item.id)} disabled={busy === item.id}>
                  <Text style={{ color: colors.danger, fontSize: 12, fontWeight: "600" }}>
                    {busy === item.id ? "…" : "Withdraw offer"}
                  </Text>
                </Pressable>
              </View>
            )}
          </View>
        );
      }}
    />
  );
}
