import { useCallback, useState } from "react";
import { View, Text, TextInput, Pressable, ActivityIndicator, ScrollView } from "react-native";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { Check, X, HelpCircle, CalendarDays, MapPin, Users } from "lucide-react-native";
import { SITE_URL } from "@/lib/supabase";
import { styles, colors } from "@/lib/styles";
import type { PartySharePreview } from "@/lib/types";

// The native counterpart of the web app's /invite/[token] page
// (src/app/[locale]/invite/[token]/page.tsx + ShareRsvpForm.tsx): the
// entry point for a party's generic, public share link (migration 033),
// as opposed to app/rsvp/[token].tsx which is a specific guest's own
// personal link. Nobody has a guest row yet when they land here, so
// this collects a name (and optional phone) to create one, then hands
// off to the normal per-guest /rsvp/[token] screen for anything after
// the first response — same flow as the web version.
type Status = "yes" | "no" | "maybe";
const OPTIONS: { key: Status; label: string; Icon: typeof Check; activeBg: string }[] = [
  { key: "yes", label: "I'll be there", Icon: Check, activeBg: colors.success },
  { key: "maybe", label: "Maybe", Icon: HelpCircle, activeBg: colors.warning },
  { key: "no", label: "Can't make it", Icon: X, activeBg: colors.danger },
];

export default function ShareInviteScreen() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const [preview, setPreview] = useState<PartySharePreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [status, setStatus] = useState<Status | null>(null);
  const [guestCount, setGuestCount] = useState(1);
  const [customAnswer, setCustomAnswer] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setNotFound(false);
    try {
      const res = await fetch(`${SITE_URL}/api/invite/${token}`);
      if (!res.ok) {
        setNotFound(true);
        return;
      }
      const { preview: data } = (await res.json()) as { preview: PartySharePreview };
      setPreview(data);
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

  async function submit() {
    if (!status) {
      setErrorMsg("Pick a response first");
      return;
    }
    if (!name.trim()) {
      setErrorMsg("Enter your name");
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`${SITE_URL}/api/invite/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim() || undefined,
          status,
          guestCount: status === "yes" ? guestCount : undefined,
          customAnswer: customAnswer.trim() || undefined,
        }),
      });
      if (!res.ok) throw new Error("failed");
      const { rsvpToken } = (await res.json()) as { rsvpToken: string };
      router.replace({ pathname: "/rsvp/[token]", params: { token: rsvpToken } });
    } catch {
      setErrorMsg("Couldn't save your response — try again");
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <View style={[styles.screen, { alignItems: "center", justifyContent: "center" }]}>
        <ActivityIndicator color={colors.gold} />
      </View>
    );
  }

  if (notFound || !preview) {
    return (
      <View style={[styles.screen, { alignItems: "center", justifyContent: "center", padding: 24, gap: 6 }]}>
        <Text style={styles.h1}>Event not found</Text>
        <Text style={[styles.subtle, { textAlign: "center" }]}>
          This link may be incorrect, or the event was cancelled.
        </Text>
      </View>
    );
  }

  const when = new Date(preview.starts_at).toLocaleString([], {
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
          You&apos;re invited
        </Text>
        <Text style={styles.h1}>{preview.title}</Text>
      </View>

      <View style={[styles.card, { gap: 10 }]}>
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
          <CalendarDays size={16} color={colors.gold} style={{ marginTop: 1 }} />
          <Text style={{ fontSize: 13, color: colors.ink, flex: 1 }}>{when}</Text>
        </View>
        {(preview.location_name || preview.location_address) && (
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
            <MapPin size={16} color={colors.gold} style={{ marginTop: 1 }} />
            <Text style={{ fontSize: 13, color: colors.ink, flex: 1 }}>
              {[preview.location_name, preview.location_address].filter(Boolean).join(" — ")}
            </Text>
          </View>
        )}
        {preview.yes_count > 0 && (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Users size={16} color={colors.gold} />
            <Text style={styles.subtle}>
              {preview.yes_count} {preview.yes_count === 1 ? "person is" : "people are"} going
            </Text>
          </View>
        )}
        {preview.notes && (
          <Text style={[styles.subtle, { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10 }]}>
            {preview.notes}
          </Text>
        )}
      </View>

      <View style={{ flexDirection: "row", gap: 8 }}>
        {OPTIONS.map(({ key, label, Icon, activeBg }) => {
          const active = status === key;
          return (
            <Pressable
              key={key}
              disabled={submitting}
              onPress={() => setStatus(key)}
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
                submitting && pressed && { opacity: 0.7 },
              ]}
            >
              <Icon size={15} color={active ? "#fff" : colors.ink} />
              <Text style={{ fontSize: 13, fontWeight: "700", color: active ? "#fff" : colors.ink }}>{label}</Text>
            </Pressable>
          );
        })}
      </View>

      {status && (
        <View style={{ gap: 10 }}>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Your name"
            placeholderTextColor={colors.inkFaint}
            style={styles.input}
          />
          <TextInput
            value={phone}
            onChangeText={setPhone}
            placeholder="Phone (optional)"
            placeholderTextColor={colors.inkFaint}
            keyboardType="phone-pad"
            style={styles.input}
          />

          {status === "yes" && preview.allow_plus_ones && (
            <View style={[styles.card, { flexDirection: "row", alignItems: "center", justifyContent: "space-between" }]}>
              <Text style={{ fontSize: 13, color: colors.ink }}>How many of you (incl. you)?</Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
                <Pressable
                  onPress={() => setGuestCount((c) => Math.max(1, c - 1))}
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
                  onPress={() => setGuestCount((c) => Math.min(20, c + 1))}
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

          {preview.custom_question && (status === "yes" || status === "maybe") && (
            <View style={[styles.card, { gap: 8 }]}>
              <Text style={{ fontSize: 13, color: colors.ink }}>{preview.custom_question}</Text>
              <TextInput
                value={customAnswer}
                onChangeText={setCustomAnswer}
                placeholder="Your answer"
                placeholderTextColor={colors.inkFaint}
                style={styles.input}
              />
            </View>
          )}

          <Pressable
            disabled={submitting}
            onPress={submit}
            style={({ pressed }) => [styles.goldButton, (submitting || pressed) && { opacity: 0.8 }]}
          >
            <Text style={styles.goldButtonText}>{submitting ? "Saving..." : "Send response"}</Text>
          </Pressable>
        </View>
      )}

      {errorMsg && <Text style={[styles.errorText, { textAlign: "center" }]}>{errorMsg}</Text>}
    </ScrollView>
  );
}
