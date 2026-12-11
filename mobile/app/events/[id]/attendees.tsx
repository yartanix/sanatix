import { useCallback, useState } from "react";
import { View, Text, TextInput, Pressable, ActivityIndicator, FlatList, Modal, Share, Linking, Alert } from "react-native";
import { useLocalSearchParams, useFocusEffect } from "expo-router";
import { Check, X, DoorOpen, UserPlus, Search, Share2, MessageCircle } from "lucide-react-native";
import { supabase, SITE_URL } from "@/lib/supabase";
import { styles, colors } from "@/lib/styles";
import type { Attendee, DirectoryProfile } from "@/lib/types";

// Mirrors the web app's EventInviteManager.tsx: search Sanatix users first
// (via add_event_invite(), which grants "shared event" messaging/group-chat
// status without a ticket booking), then fall back to sharing the event's
// own page link via WhatsApp/native share for people with no Sanatix
// account. Uses the same modal-picker idiom mobile/app/parties/[id].tsx
// already established for its own "Search Sanatix users" flow.
export default function AttendeesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [attendees, setAttendees] = useState<Attendee[]>([]);
  const [eventTitle, setEventTitle] = useState("");
  const [loading, setLoading] = useState(true);
  const [code, setCode] = useState("");
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);

  const [invitedProfiles, setInvitedProfiles] = useState<DirectoryProfile[]>([]);
  const [invitePickerOpen, setInvitePickerOpen] = useState(false);
  const [directory, setDirectory] = useState<DirectoryProfile[]>([]);
  const [directoryQuery, setDirectoryQuery] = useState("");
  const [directoryLoading, setDirectoryLoading] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase
      .from("bookings")
      .select("id, quantity, total_amount, currency, status, qr_code, checked_in_at, created_at, profiles(full_name, phone), ticket_types(name_ar, name_en)")
      .eq("event_id", id)
      .order("created_at", { ascending: false });
    setAttendees((data ?? []) as unknown as Attendee[]);

    const { data: eventRow } = await supabase
      .from("events")
      .select("title_en, title_ar")
      .eq("id", id)
      .single();
    if (eventRow) setEventTitle(eventRow.title_en || eventRow.title_ar || "");

    const { data: inviteRows } = await supabase
      .from("event_invites")
      .select("invited_user_id")
      .eq("event_id", id);
    const invitedIds = (inviteRows ?? []).map((r) => r.invited_user_id as string);
    if (invitedIds.length) {
      const { data: profileRows } = await supabase.from("directory_profiles").select("*").in("id", invitedIds);
      setInvitedProfiles((profileRows ?? []) as DirectoryProfile[]);
    } else {
      setInvitedProfiles([]);
    }

    setLoading(false);
  }, [id]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function checkIn() {
    const ref = code.trim();
    if (!ref || checking) return;
    setChecking(true);
    setResult(null);
    const { data, error } = await supabase.rpc("check_in_booking", { p_event_id: id, p_code: ref });
    setChecking(false);
    setCode("");
    if (error) {
      setResult({ ok: false, message: "No matching confirmed booking" });
      return;
    }
    const row = Array.isArray(data) ? data[0] : data;
    setResult({
      ok: true,
      message: row?.already_checked_in ? `${row.guest_name} — already checked in` : `${row?.guest_name} — checked in ✓`,
    });
    load();
  }

  async function searchDirectory(q: string) {
    setDirectoryLoading(true);
    const { data } = await supabase.rpc("search_directory", { q: q.trim() || null, limit_n: 50 });
    setDirectory((data ?? []) as DirectoryProfile[]);
    setDirectoryLoading(false);
  }

  function openInvitePicker() {
    setInviteError(null);
    setInvitePickerOpen(true);
    searchDirectory("");
  }

  async function handlePickUser(profile: DirectoryProfile) {
    setInviteError(null);
    const { error } = await supabase.rpc("add_event_invite", { p_event_id: id, p_user_id: profile.id });
    if (error) {
      setInviteError("Couldn't send that invite. Try again.");
      return;
    }
    setInvitedProfiles((prev) => (prev.some((p) => p.id === profile.id) ? prev : [...prev, profile]));
  }

  function shareUrl() {
    return `${SITE_URL}/events/${id}`;
  }

  function shareText() {
    return `You're invited to "${eventTitle}" on Sanatix! Details here:`;
  }

  async function shareWhatsApp() {
    const text = `${shareText()} ${shareUrl()}`;
    try {
      await Linking.openURL(`https://wa.me/?text=${encodeURIComponent(text)}`);
    } catch {
      Alert.alert("Couldn't open WhatsApp", "Is it installed on this device?");
    }
  }

  async function shareGeneric() {
    try {
      await Share.share({ message: `${shareText()} ${shareUrl()}` });
    } catch {
      // user dismissed the share sheet — nothing to do
    }
  }

  return (
    <View style={styles.screen}>
      <View style={{ padding: 20, gap: 10 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <DoorOpen size={15} color={colors.gold} />
          <Text style={{ fontSize: 14, fontWeight: "700", color: colors.ink }}>Check in an attendee</Text>
        </View>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <TextInput
            style={[styles.input, { flex: 1 }]}
            placeholder="Ticket code"
            placeholderTextColor={colors.inkFaint}
            autoCapitalize="characters"
            value={code}
            onChangeText={setCode}
          />
          <Pressable style={[styles.goldButton, { paddingHorizontal: 18 }]} onPress={checkIn} disabled={checking}>
            {checking ? <ActivityIndicator color={colors.midnight} /> : <Text style={styles.goldButtonText}>Go</Text>}
          </Pressable>
        </View>
        {result && (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: result.ok ? "#10B98114" : "#E11D4814", borderRadius: 10, padding: 10 }}>
            {result.ok ? <Check size={14} color={colors.success} /> : <X size={14} color={colors.danger} />}
            <Text style={{ fontSize: 13, color: result.ok ? colors.success : colors.danger, fontWeight: "600" }}>{result.message}</Text>
          </View>
        )}

        <View style={[styles.card, { marginTop: 6, gap: 10 }]}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Text style={{ fontSize: 14, fontWeight: "700", color: colors.ink }}>Invite people</Text>
            <Pressable
              style={[styles.goldButton, { flexDirection: "row", gap: 6, paddingHorizontal: 14, paddingVertical: 8 }]}
              onPress={openInvitePicker}
            >
              <UserPlus size={14} color={colors.midnight} />
              <Text style={[styles.goldButtonText, { fontSize: 12 }]}>Search Sanatix users</Text>
            </Pressable>
          </View>
          <Text style={[styles.subtle, { fontSize: 12 }]}>
            Inviting someone grants messaging and the event&apos;s group chat without a ticket booking.
          </Text>
          {invitedProfiles.length > 0 && (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {invitedProfiles.map((p) => (
                <View key={p.id} style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: "#F3F1EA" }}>
                  <Text style={{ fontSize: 11, fontWeight: "600", color: colors.ink }}>{p.full_name ?? "Sanatix user"}</Text>
                </View>
              ))}
            </View>
          )}
          <View style={{ flexDirection: "row", gap: 8, marginTop: 2 }}>
            <Pressable
              style={[styles.outlineButton, { flex: 1, flexDirection: "row", gap: 6, justifyContent: "center", paddingVertical: 10 }]}
              onPress={shareWhatsApp}
            >
              <MessageCircle size={14} color={colors.ink} />
              <Text style={styles.outlineButtonText}>WhatsApp</Text>
            </Pressable>
            <Pressable
              style={[styles.outlineButton, { flex: 1, flexDirection: "row", gap: 6, justifyContent: "center", paddingVertical: 10 }]}
              onPress={shareGeneric}
            >
              <Share2 size={14} color={colors.ink} />
              <Text style={styles.outlineButtonText}>Share</Text>
            </Pressable>
          </View>
        </View>
      </View>

      {loading ? (
        <ActivityIndicator color={colors.gold} style={{ marginTop: 20 }} />
      ) : (
        <FlatList
          data={attendees}
          keyExtractor={(a) => a.id}
          contentContainerStyle={{ padding: 20, paddingTop: 0, gap: 8 }}
          ListEmptyComponent={<Text style={[styles.subtle, { textAlign: "center", marginTop: 30 }]}>No bookings yet</Text>}
          renderItem={({ item }) => (
            <View style={[styles.card, { flexDirection: "row", justifyContent: "space-between", alignItems: "center" }]}>
              <View>
                <Text style={{ fontWeight: "600", color: colors.ink }}>{item.profiles?.full_name ?? "—"}</Text>
                <Text style={styles.subtle}>{item.ticket_types?.name_en ?? "—"} · x{item.quantity}</Text>
              </View>
              {item.checked_in_at ? (
                <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: "#10B98114" }}>
                  <Text style={{ fontSize: 11, fontWeight: "700", color: colors.success }}>Checked in</Text>
                </View>
              ) : (
                <Text style={{ fontSize: 11, color: colors.inkFaint }}>—</Text>
              )}
            </View>
          )}
        />
      )}

      <Modal visible={invitePickerOpen} animationType="slide" onRequestClose={() => setInvitePickerOpen(false)}>
        <View style={[styles.screen, { paddingTop: 50 }]}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, marginBottom: 10 }}>
            <Text style={styles.h1}>Search Sanatix users</Text>
            <Pressable onPress={() => setInvitePickerOpen(false)}>
              <X size={22} color={colors.ink} />
            </Pressable>
          </View>
          <Text style={[styles.subtle, { paddingHorizontal: 20, marginBottom: 10 }]}>
            Inviting someone grants messaging and the event&apos;s group chat without a ticket booking.
          </Text>
          <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 20, marginBottom: 6 }}>
            <Search size={15} color={colors.inkFaint} style={{ position: "absolute", left: 34, zIndex: 1 }} />
            <TextInput
              style={[styles.input, { flex: 1, paddingLeft: 38 }]}
              placeholder="Search by name..."
              placeholderTextColor={colors.inkFaint}
              value={directoryQuery}
              onChangeText={(v) => {
                setDirectoryQuery(v);
                searchDirectory(v);
              }}
            />
          </View>
          {inviteError && <Text style={[styles.errorText, { marginHorizontal: 20 }]}>{inviteError}</Text>}
          {directoryLoading ? (
            <ActivityIndicator color={colors.gold} style={{ marginTop: 20 }} />
          ) : (
            <FlatList
              data={directory.filter((p) => !invitedProfiles.some((ip) => ip.id === p.id))}
              keyExtractor={(p) => p.id}
              contentContainerStyle={{ padding: 20, gap: 8 }}
              ListEmptyComponent={<Text style={[styles.subtle, { textAlign: "center", marginTop: 20 }]}>No one found</Text>}
              renderItem={({ item }) => (
                <Pressable
                  style={[styles.card, { flexDirection: "row", alignItems: "center", justifyContent: "space-between" }]}
                  onPress={() => handlePickUser(item)}
                >
                  <Text style={{ fontWeight: "700", color: colors.ink }}>{item.full_name ?? "Sanatix user"}</Text>
                  <UserPlus size={16} color={colors.gold} />
                </Pressable>
              )}
            />
          )}
        </View>
      </Modal>
    </View>
  );
}
