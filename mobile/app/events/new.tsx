import { useState } from "react";
import { View, Text, TextInput, Pressable, ActivityIndicator, ScrollView, Platform, Switch } from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import { router } from "expo-router";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth-context";
import { styles, colors } from "@/lib/styles";
import { EVENT_CATEGORIES, EVENT_CATEGORY_LABEL } from "@/lib/constants";

const label = { fontSize: 13, fontWeight: "600" as const, color: colors.ink, marginTop: 16, marginBottom: 6 };

export default function NewEventScreen() {
  const { session } = useAuth();
  const [titleAr, setTitleAr] = useState("");
  const [titleEn, setTitleEn] = useState("");
  const [descriptionAr, setDescriptionAr] = useState("");
  const [descriptionEn, setDescriptionEn] = useState("");
  const [coverImage, setCoverImage] = useState("");
  const [venueCity, setVenueCity] = useState("");
  const [venueName, setVenueName] = useState("");
  const [category, setCategory] = useState<string>("community");
  const [isFree, setIsFree] = useState(true);
  const [startsAt, setStartsAt] = useState<Date>(() => {
    const d = new Date();
    d.setHours(18, 0, 0, 0);
    d.setDate(d.getDate() + 7);
    return d;
  });
  const [endsAt, setEndsAt] = useState<Date>(() => {
    const d = new Date();
    d.setHours(21, 0, 0, 0);
    d.setDate(d.getDate() + 7);
    return d;
  });
  const [showPicker, setShowPicker] = useState<"start-date" | "start-time" | "end-date" | "end-time" | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const canSubmit = titleAr.trim() && titleEn.trim() && venueCity.trim() && endsAt > startsAt && !saving && !!session;

  async function handleSubmit() {
    if (!canSubmit || !session) return;
    setSaving(true);
    setErrorMsg(null);
    const { data, error } = await supabase
      .from("events")
      .insert({
        organizer_id: session.user.id,
        title_ar: titleAr.trim(),
        title_en: titleEn.trim(),
        description_ar: descriptionAr.trim() || null,
        description_en: descriptionEn.trim() || null,
        cover_image: coverImage.trim() || null,
        venue_name: venueName.trim() || null,
        venue_city: venueCity.trim(),
        starts_at: startsAt.toISOString(),
        ends_at: endsAt.toISOString(),
        status: "draft",
        is_free: isFree,
        category,
        tags: [],
      })
      .select()
      .single();

    setSaving(false);
    if (error || !data) {
      setErrorMsg(error?.message ?? "Couldn't create the event — try again");
      return;
    }
    router.replace({ pathname: "/events/[id]", params: { id: data.id } });
  }

  function applyPicked(selected: Date) {
    if (showPicker === "start-date") {
      setStartsAt((prev) => {
        const next = new Date(prev);
        next.setFullYear(selected.getFullYear(), selected.getMonth(), selected.getDate());
        return next;
      });
    } else if (showPicker === "start-time") {
      setStartsAt((prev) => {
        const next = new Date(prev);
        next.setHours(selected.getHours(), selected.getMinutes());
        return next;
      });
    } else if (showPicker === "end-date") {
      setEndsAt((prev) => {
        const next = new Date(prev);
        next.setFullYear(selected.getFullYear(), selected.getMonth(), selected.getDate());
        return next;
      });
    } else if (showPicker === "end-time") {
      setEndsAt((prev) => {
        const next = new Date(prev);
        next.setHours(selected.getHours(), selected.getMinutes());
        return next;
      });
    }
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ padding: 20, paddingBottom: 60 }}>
      <Text style={styles.subtle}>This creates a draft — publish it from the edit screen once it&apos;s ready.</Text>

      <Text style={label}>Title (English)</Text>
      <TextInput style={styles.input} placeholder="e.g. Riyadh Food Festival" placeholderTextColor={colors.inkFaint} value={titleEn} onChangeText={setTitleEn} />

      <Text style={label}>Title (Arabic)</Text>
      <TextInput style={styles.input} placeholder="مثال: مهرجان الطعام" placeholderTextColor={colors.inkFaint} value={titleAr} onChangeText={setTitleAr} />

      <Text style={label}>Description (English)</Text>
      <TextInput
        style={[styles.input, { height: 80, textAlignVertical: "top" }]}
        placeholder="What should attendees know?"
        placeholderTextColor={colors.inkFaint}
        value={descriptionEn}
        onChangeText={setDescriptionEn}
        multiline
      />

      <Text style={label}>Description (Arabic)</Text>
      <TextInput
        style={[styles.input, { height: 80, textAlignVertical: "top" }]}
        placeholder="ما الذي يجب أن يعرفه الحضور؟"
        placeholderTextColor={colors.inkFaint}
        value={descriptionAr}
        onChangeText={setDescriptionAr}
        multiline
      />

      <Text style={label}>Cover image URL</Text>
      <TextInput style={styles.input} placeholder="https://..." placeholderTextColor={colors.inkFaint} value={coverImage} onChangeText={setCoverImage} autoCapitalize="none" />

      <Text style={label}>City</Text>
      <TextInput style={styles.input} placeholder="Riyadh" placeholderTextColor={colors.inkFaint} value={venueCity} onChangeText={setVenueCity} />

      <Text style={label}>Venue name (optional)</Text>
      <TextInput style={styles.input} placeholder="e.g. King Fahd Stadium" placeholderTextColor={colors.inkFaint} value={venueName} onChangeText={setVenueName} />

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
      {!(endsAt > startsAt) && <Text style={styles.errorText}>End time must be after the start time</Text>}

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

      {errorMsg && <Text style={styles.errorText}>{errorMsg}</Text>}

      <Pressable style={[styles.goldButton, { marginTop: 24 }, !canSubmit && styles.disabled]} onPress={handleSubmit} disabled={!canSubmit}>
        {saving ? <ActivityIndicator color={colors.midnight} /> : <Text style={styles.goldButtonText}>Create draft</Text>}
      </Pressable>
    </ScrollView>
  );
}
