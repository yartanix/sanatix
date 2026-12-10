import { useCallback, useState } from "react";
import { View, Text, TextInput, Pressable, ActivityIndicator, ScrollView, Linking } from "react-native";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { Check, X, HelpCircle, CalendarDays, MapPin, CalendarPlus, ExternalLink } from "lucide-react-native";
import { SITE_URL } from "@/lib/supabase";
import { styles, colors } from "@/lib/styles";
import { addEventToCalendar } from "@/lib/calendar";
import type { RsvpDetails, RsvpStatus } from "@/lib/types";

// The native counterpart of the web app's /rsvp/[token] page
// (src/app/[locale]/rsvp/[token]/page.tsx + RsvpForm.tsx) — this is a
// guest's own personal invite link. Until this screen existed, tapping
// an RSVP link (from a WhatsApp invite, an SMS, or a shared link) always
// kicked the guest out to a browser; now it opens natively when the app
// is installed, while the exact same link still works in a browser for
// anyone who doesn't have the app. Deliberately talks to the plain
// /api/rsvp/[token] REST route rather than the supabase client — the
// token in the URL *is* the credential (see that route's own comment),
// so no Supabase session is required and a guest with no Sanatix
// account at all can still RSVP from here.
const OPTIONS: { key: RsvpStatus & ("yes" | "no" | "maybe"); label: string; Icon: typeof Check; activeBg: string }[] = [
  { key: "yes", label: "I'll be there", Icon: Check, activeBg: colors.success },
  { key: "maybe", label: "Maybe", Icon: HelpCircle, activeBg: colors.warning },
  { key: "no", label: "Can't make it", Icon: X, activeBg: colors.danger },
];

export default function RsvpScreen() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const [rsvp, setRsvp] = useState<RsvpDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [status, setStatus] = useState<RsvpStatus>("pending");
  const [guestCount, setGuestCount] = useState(1);
  const [customAnswer, setCustomAnswer] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setNotFound(false);
    try {
      const res = await fetch(`${SITE_URL}/api/rsvp/${token}`);
      if (!res.ok) {
        setNotFound(true);
        return;
      }
      const { rsvp: data } = (await res.json()) as { rsvp: RsvpDetails };
      setRsvp(data);
      setStatus(data.guest_rsvp_status);
      setGuestCount(data.guest_count || 1);
      setCustomAnswer(data.custom_answer ?? "");
      setSaved(data.guest_rsvp_status !== "pending");
    } catch {
      setNotFound(true);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  async function respond(newStatus: "yes" | "no" | "maybe", count: number, answer?: string) {
    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`${SITE_URL}/api/rsvp/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: newStatus,
          guestCount: count,
          customAnswer: answer !== undefined ? answer : customAnswer || undefined,
        }),
      });
      if (!res.ok) throw new Error("failed");
      setStatus(newStatus);
      setSaved(true);
    } catch {
      setErrorMsg("Couldn't save your response — try again");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <View style={[styles.screen, { alignItems: "center", justifyContent: "center" }]}>
        <ActivityIndicator color={colors.gold} />
      </View>
    );
  }

  if (notFound || !rsvp) {
    return (
      <View style={[styles.screen, { alignItems: "center", justifyContent: "center", padding: 24, gap: 6 }]}>
        <Text style={styles.h1}>Invitation not found</Text>
        <Text style={[styles.subtle, { textAlign: "center" }]}>
          This link may be incorrect, or the party was cancelled.
        </Text>
      </View>
    );
  }

  const when = new Date(rsvp.starts_at).toLocaleString([], {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: 60 }}>
      <View style={{ gap: 4 }}>
        <Text style={[styles.subtle, { color: colors.gold, fontWeight: "700", textTransform: "uppercase", fontSize: 11 }]}>
          Hi {rsvp.guest_name}, you&apos;re invited
        </Text>
        <Text style={styles.h1}>{rsvp.title}</Text>
      </View>

      <View style={[styles.card, { gap: 10 }]}>
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
          <CalendarDays size={16} color={colors.gold} style={{ marginTop: 1 }} />
          <Text style={{ fontSize: 13, color: colors.ink, flex: 1 }}>{when}</Text>
        </View>
        {(rsvp.location_name || rsvp.location_address) && (
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
            <MapPin size={16} color={colors.gold} style={{ marginTop: 1 }} />
            <Text style={{ fontSize: 13, color: colors.ink, flex: 1 }}>
              {[rsvp.location_name, rsvp.location_address].filter(Boolean).join(" — ")}
            </Text>
          </View>
        )}
        {rsvp.notes && (
          <Text style={[styles.subtle, { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10 }]}>
            {rsvp.notes}
          </Text>
        )}
      </View>

      <Pressable
        style={({ pressed }) => [styles.outlineButton, { flexDirection: "row", gap: 8 }, pressed && { opacity: 0.7 }]}
        onPress={() =>
          addEventToCalendar({
            title: rsvp.title,
            startsAt: rsvp.starts_at,
            endsAt: rsvp.ends_at,
            location: [rsvp.location_name, rsvp.location_address].filter(Boolean).join(" — ") || null,
            notes: rsvp.notes,
          })
        }
      >
        <CalendarPlus size={15} color={colors.ink} />
        <Text style={styles.outlineButtonText}>Add to calendar</Text>
      </Pressable>

      <View style={{ flexDirection: "row", gap: 8 }}>
        {OPTIONS.map(({ key, label, Icon, activeBg }) => {
          const active = status === key;
          return (
            <Pressable
              key={key}
              disabled={saving}
              onPress={() => respond(key, guestCount)}
              style={({ pressed }) => [
                {
                  flex: 1,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                  borderRadius: 14,
                  paddingVertical: 14,
                  borderWidth: 1,
                  borderColor: active ? activeBg : colors.border,
                  backgroundColor: active ? activeBg : "#fff",
                },
                saving && pressed && { opacity: 0.7 },
              ]}
            >
              <Icon size={15} color={active ? "#fff" : colors.ink} />
              <Text style={{ fontSize: 13, fontWeight: "700", color: active ? "#fff" : colors.ink }}>{label}</Text>
            </Pressable>
          );
        })}
      </View>

      {status === "yes" && rsvp.allow_plus_ones && (
        <View
          style={[
            styles.card,
            { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
          ]}
        >
          <Text style={{ fontSize: 13, color: colors.ink }}>How many of you (incl. you)?</Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
            <Pressable
              onPress={() => {
                const next = Math.max(1, guestCount - 1);
                setGuestCount(next);
                respond("yes", next);
              }}
              style={{
                width: 30,
                height: 30,
                borderRadius: 15,
                borderWidth: 1,
                borderColor: colors.border,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text style={{ fontSize: 16, color: colors.ink }}>−</Text>
            </Pressable>
            <Text style={{ fontWeight: "700", color: colors.ink, fontSize: 15, minWidth: 18, textAlign: "center" }}>
              {guestCount}
            </Text>
            <Pressable
              onPress={() => {
                const next = Math.min(20, guestCount + 1);
                setGuestCount(next);
                respond("yes", next);
              }}
              style={{
                width: 30,
                height: 30,
                borderRadius: 15,
                borderWidth: 1,
                borderColor: colors.border,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text style={{ fontSize: 16, color: colors.ink }}>+</Text>
            </Pressable>
          </View>
        </View>
      )}

      {rsvp.custom_question && (status === "yes" || status === "maybe") && (
        <View style={[styles.card, { gap: 8 }]}>
          <Text style={{ fontSize: 13, color: colors.ink }}>{rsvp.custom_question}</Text>
          <TextInput
            value={customAnswer}
            onChangeText={setCustomAnswer}
            onBlur={() => respond(status as "yes" | "maybe", guestCount, customAnswer)}
            placeholder="Your answer"
            placeholderTextColor={colors.inkFaint}
            style={styles.input}
          />
        </View>
      )}

      {status === "yes" && (
        <View style={[styles.card, { alignItems: "center", gap: 6 }]}>
          <Text style={[styles.subtle, { fontWeight: "700" }]}>Your entry code — show this at the door</Text>
          <Text style={{ fontFamily: "monospace", fontSize: 20, letterSpacing: 3, color: colors.ink, fontWeight: "700" }}>
            {token?.slice(0, 8).toUpperCase()}
          </Text>
          {rsvp.require_entry_code && rsvp.entry_code && (
            <Text style={[styles.subtle, { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 8, marginTop: 4 }]}>
              Password: <Text style={{ fontWeight: "700", color: colors.ink }}>{rsvp.entry_code}</Text>
            </Text>
          )}
          <Pressable
            onPress={() => Linking.openURL(`${SITE_URL}/rsvp/${token}`)}
            style={{ flexDirection: "row", alignItems: "center", gap: 5, marginTop: 6 }}
          >
            <ExternalLink size={12} color={colors.inkFaint} />
            <Text style={[styles.subtle, { textDecorationLine: "underline" }]}>View as a QR code on the web</Text>
          </Pressable>
        </View>
      )}

      {saved && !errorMsg && (
        <Text style={[styles.subtle, { textAlign: "center" }]}>
          Your response is saved — you can change it anytime
        </Text>
      )}
      {errorMsg && <Text style={[styles.errorText, { textAlign: "center" }]}>{errorMsg}</Text>}
    </ScrollView>
  );
}
