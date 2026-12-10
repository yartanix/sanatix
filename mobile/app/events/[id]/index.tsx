import { useCallback, useState } from "react";
import { View, Text, TextInput, Pressable, ActivityIndicator, ScrollView, Platform, Switch } from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import { router, useLocalSearchParams, useFocusEffect } from "expo-router";
import { Users, Ticket as TicketIcon, Plus, MessagesSquare } from "lucide-react-native";
import { supabase } from "@/lib/supabase";
import { styles, colors } from "@/lib/styles";
import { EVENT_CATEGORIES, EVENT_CATEGORY_LABEL } from "@/lib/constants";
import type { SanatixEvent, TicketType } from "@/lib/types";

const label = { fontSize: 13, fontWeight: "600" as const, color: colors.ink, marginTop: 16, marginBottom: 6 };
const STATUSES: SanatixEvent["status"][] = ["draft", "published", "cancelled", "completed"];

export default function EditEventScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [event, setEvent] = useState<SanatixEvent | null>(null);
  const [tickets, setTickets] = useState<TicketType[]>([]);
  const [titleAr, setTitleAr] = useState("");
  const [titleEn, setTitleEn] = useState("");
  const [descriptionAr, setDescriptionAr] = useState("");
  const [descriptionEn, setDescriptionEn] = useState("");
  const [coverImage, setCoverImage] = useState("");
  const [venueName, setVenueName] = useState("");
  const [venueCity, setVenueCity] = useState("");
  const [category, setCategory] = useState<string>("community");
  const [isFree, setIsFree] = useState(false);
  const [startsAt, setStartsAt] = useState<Date>(new Date());
  const [endsAt, setEndsAt] = useState<Date>(new Date());
  const [showPicker, setShowPicker] = useState<"start-date" | "start-time" | "end-date" | "end-time" | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [joiningChat, setJoiningChat] = useState(false);

  const load = useCallback(async () => {
    const [{ data: ev }, { data: tt }] = await Promise.all([
      supabase.from("events").select("*").eq("id", id).single(),
      supabase.from("ticket_types").select("*").eq("event_id", id).order("price", { ascending: true }),
    ]);
    if (ev) {
      setEvent(ev as SanatixEvent);
      setTitleAr(ev.title_ar);
      setTitleEn(ev.title_en);
      setDescriptionAr(ev.description_ar ?? "");
      setDescriptionEn(ev.description_en ?? "");
      setCoverImage(ev.cover_image ?? "");
      setVenueName(ev.venue_name ?? "");
      setVenueCity(ev.venue_city);
      setCategory(ev.category);
      setIsFree(ev.is_free);
      setStartsAt(new Date(ev.starts_at));
      setEndsAt(new Date(ev.ends_at));
    }
    setTickets((tt ?? []) as TicketType[]);
    setLoading(false);
  }, [id]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const canSave = titleAr.trim() && titleEn.trim() && venueCity.trim() && endsAt > startsAt;

  async function save() {
    if (!event || !canSave) return;
    setSaving(true);
    await supabase
      .from("events")
      .update({
        title_ar: titleAr.trim(),
        title_en: titleEn.trim(),
        description_ar: descriptionAr.trim() || null,
        description_en: descriptionEn.trim() || null,
        cover_image: coverImage.trim() || null,
        venue_name: venueName.trim() || null,
        venue_city: venueCity.trim(),
        category,
        is_free: isFree,
        starts_at: startsAt.toISOString(),
        ends_at: endsAt.toISOString(),
      })
      .eq("id", event.id);
    setSaving(false);
  }

  function applyPicked(selected: Date) {
    if (showPicker === "start-date") {
      setStartsAt((prev) => { const n = new Date(prev); n.setFullYear(selected.getFullYear(), selected.getMonth(), selected.getDate()); return n; });
    } else if (showPicker === "start-time") {
      setStartsAt((prev) => { const n = new Date(prev); n.setHours(selected.getHours(), selected.getMinutes()); return n; });
    } else if (showPicker === "end-date") {
      setEndsAt((prev) => { const n = new Date(prev); n.setFullYear(selected.getFullYear(), selected.getMonth(), selected.getDate()); return n; });
    } else if (showPicker === "end-time") {
      setEndsAt((prev) => { const n = new Date(prev); n.setHours(selected.getHours(), selected.getMinutes()); return n; });
    }
  }

  async function openEventChat() {
    if (!event) return;
    setJoiningChat(true);
    const { data, error } = await supabase.rpc("join_event_group", { p_event_id: event.id });
    setJoiningChat(false);
    if (error) {
      return;
    }
    router.push({ pathname: "/community/chat/[id]", params: { id: data as string } });
  }

  async function setStatus(status: SanatixEvent["status"]) {
    if (!event) return;
    await supabase.from("events").update({ status }).eq("id", event.id);
    setEvent({ ...event, status });
  }

  async function addTicketType() {
    if (!event) return;
    const { data } = await supabase
      .from("ticket_types")
      .insert({ event_id: event.id, name_ar: "عام", name_en: "General", price: 0, currency: "SAR", total_quantity: 50, status: "available" })
      .select()
      .single();
    if (data) setTickets((t) => [...t, data as TicketType]);
  }

  if (loading || !event) {
    return (
      <View style={[styles.screen, { alignItems: "center", justifyContent: "center" }]}>
        <ActivityIndicator color={colors.gold} />
      </View>
    );
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ padding: 20, paddingBottom: 60 }}>
      <View style={{ flexDirection: "row", gap: 8, marginBottom: 16 }}>
        {STATUSES.map((s) => (
          <Pressable
            key={s}
            onPress={() => setStatus(s)}
            style={{
              paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999,
              backgroundColor: event.status === s ? colors.gold : "#fff",
              borderWidth: 1, borderColor: event.status === s ? colors.gold : colors.border,
            }}
          >
            <Text style={{ fontSize: 11, fontWeight: "700", color: event.status === s ? colors.midnight : colors.inkFaint, textTransform: "capitalize" }}>{s}</Text>
          </Pressable>
        ))}
      </View>

      <Text style={label}>Title (English)</Text>
      <TextInput style={styles.input} value={titleEn} onChangeText={setTitleEn} />
      <Text style={label}>Title (Arabic)</Text>
      <TextInput style={styles.input} value={titleAr} onChangeText={setTitleAr} />

      <Text style={label}>Description (English)</Text>
      <TextInput style={[styles.input, { height: 80, textAlignVertical: "top" }]} value={descriptionEn} onChangeText={setDescriptionEn} multiline />
      <Text style={label}>Description (Arabic)</Text>
      <TextInput style={[styles.input, { height: 80, textAlignVertical: "top" }]} value={descriptionAr} onChangeText={setDescriptionAr} multiline />

      <Text style={label}>Cover image URL</Text>
      <TextInput style={styles.input} value={coverImage} onChangeText={setCoverImage} placeholder="https://..." placeholderTextColor={colors.inkFaint} autoCapitalize="none" />

      <Text style={label}>Venue name</Text>
      <TextInput style={styles.input} value={venueName} onChangeText={setVenueName} />
      <Text style={label}>City</Text>
      <TextInput style={styles.input} value={venueCity} onChangeText={setVenueCity} />

      <Text style={label}>Category</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {EVENT_CATEGORIES.map((c) => (
          <Pressable
            key={c}
            onPress={() => setCategory(c)}
            style={{
              paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999,
              backgroundColor: category === c ? colors.gold : "#fff",
              borderWidth: 1, borderColor: category === c ? colors.gold : colors.border,
            }}
          >
            <Text style={{ fontSize: 12, fontWeight: "600", color: category === c ? colors.midnight : colors.inkFaint }}>
              {EVENT_CATEGORY_LABEL[c].en}
            </Text>
          </Pressable>
        ))}
      </View>

      <Text style={label}>Start date & time</Text>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Pressable style={[styles.outlineButton, { flex: 1 }]} onPress={() => setShowPicker("start-date")}>
          <Text style={styles.outlineButtonText}>{startsAt.toLocaleDateString()}</Text>
        </Pressable>
        <Pressable style={[styles.outlineButton, { flex: 1 }]} onPress={() => setShowPicker("start-time")}>
          <Text style={styles.outlineButtonText}>{startsAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</Text>
        </Pressable>
      </View>

      <Text style={label}>End date & time</Text>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Pressable style={[styles.outlineButton, { flex: 1 }]} onPress={() => setShowPicker("end-date")}>
          <Text style={styles.outlineButtonText}>{endsAt.toLocaleDateString()}</Text>
        </Pressable>
        <Pressable style={[styles.outlineButton, { flex: 1 }]} onPress={() => setShowPicker("end-time")}>
          <Text style={styles.outlineButtonText}>{endsAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</Text>
        </Pressable>
      </View>
      { !(endsAt > startsAt) && <Text style={styles.errorText}>End time must be after the start time</Text>}

      {showPicker && (
        <DateTimePicker
          value={showPicker.startsWith("start") ? startsAt : endsAt}
          mode={showPicker.endsWith("date") ? "date" : "time"}
          display={Platform.OS === "ios" ? "spinner" : "default"}
          onChange={(_event, selected) => {
            setShowPicker(null);
            if (!selected) return;
            applyPicked(selected);
          }}
        />
      )}

      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 18 }}>
        <Text style={{ fontSize: 14, color: colors.ink }}>This is a free event</Text>
        <Switch value={isFree} onValueChange={setIsFree} trackColor={{ true: colors.gold }} />
      </View>

      <Pressable style={[styles.goldButton, { marginTop: 16 }, !canSave && styles.disabled]} onPress={save} disabled={!canSave}>
        {saving ? <ActivityIndicator color={colors.midnight} /> : <Text style={styles.goldButtonText}>Save changes</Text>}
      </Pressable>

      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 28, marginBottom: 10 }}>
        <Text style={{ fontSize: 15, fontWeight: "700", color: colors.ink }}>Ticket types</Text>
        <Pressable onPress={addTicketType} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <Plus size={14} color={colors.gold} />
          <Text style={{ fontSize: 13, fontWeight: "600", color: colors.gold }}>Add</Text>
        </Pressable>
      </View>
      {tickets.length === 0 ? (
        <Text style={styles.subtle}>No ticket types yet</Text>
      ) : (
        <View style={{ gap: 8 }}>
          {tickets.map((t) => (
            <View key={t.id} style={[styles.card, { flexDirection: "row", alignItems: "center", gap: 10 }]}>
              <TicketIcon size={16} color={colors.gold} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: "600", color: colors.ink }}>{t.name_en}</Text>
                <Text style={styles.subtle}>{t.price === 0 ? "Free" : `${t.price} ${t.currency}`} · {t.sold_quantity}/{t.total_quantity} sold</Text>
              </View>
            </View>
          ))}
        </View>
      )}

      <Pressable
        style={[styles.goldButton, { marginTop: 24, flexDirection: "row", gap: 8 }, joiningChat && styles.disabled]}
        onPress={openEventChat}
        disabled={joiningChat}
      >
        {joiningChat ? <ActivityIndicator color={colors.midnight} /> : <MessagesSquare size={16} color={colors.midnight} />}
        <Text style={styles.goldButtonText}>Event chat</Text>
      </Pressable>

      <Pressable
        style={[styles.outlineButton, { marginTop: 10, flexDirection: "row", gap: 8 }]}
        onPress={() => router.push(`/events/${event.id}/attendees`)}
      >
        <Users size={16} color={colors.ink} />
        <Text style={styles.outlineButtonText}>View attendees & check in</Text>
      </Pressable>
    </ScrollView>
  );
}
