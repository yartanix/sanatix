import { useCallback, useState } from "react";
import { View, Text, ScrollView, Pressable, ActivityIndicator, Image } from "react-native";
import { useLocalSearchParams, useFocusEffect, router } from "expo-router";
import { Minus, Plus, Ticket, Lock, MapPin, Calendar } from "lucide-react-native";
import { supabase } from "@/lib/supabase";
import { continueAsGuest } from "@/lib/guest";
import { styles, colors } from "@/lib/styles";
import type { SanatixEvent, TicketType } from "@/lib/types";

// Mirrors src/components/events/TicketSelector.tsx + src/lib/booking/pricing.ts
// on the web — same +/- stepper, same 10-per-type cap, same totals math —
// so a buyer sees the same thing and gets charged the same amount on
// either surface. create_bookings() (supabase/migrations/002, 036-038) is
// the one place that actually locks stock and decides the real charge;
// everything here is just showing that correctly before the buyer commits.
const MAX_PER_TICKET_TYPE = 10;

function money(amount: number, currency: string) {
  if (amount === 0) return "Free";
  return `${amount.toFixed(2)} ${currency}`;
}

export default function DiscoverEventScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [event, setEvent] = useState<SanatixEvent | null>(null);
  const [tickets, setTickets] = useState<TicketType[]>([]);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [booking, setBooking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [{ data: ev }, { data: tt }] = await Promise.all([
      supabase.from("events").select("*").eq("id", id).eq("status", "published").single(),
      supabase.from("ticket_types").select("*").eq("event_id", id).order("price", { ascending: true }),
    ]);
    setEvent((ev as SanatixEvent) ?? null);
    setTickets((tt ?? []) as TicketType[]);
    setLoading(false);
  }, [id]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  function updateQuantity(ticketId: string, delta: number, remaining: number) {
    setQuantities((prev) => {
      const current = prev[ticketId] ?? 0;
      const next = Math.max(0, Math.min(MAX_PER_TICKET_TYPE, remaining, current + delta));
      return { ...prev, [ticketId]: next };
    });
  }

  const available = tickets.filter((t) => t.status === "available" && t.sold_quantity < t.total_quantity);
  const totalItems = Object.values(quantities).reduce((a, b) => a + b, 0);
  const totalAmount = available.reduce((sum, t) => sum + (quantities[t.id] ?? 0) * t.price, 0);
  const currency = available[0]?.currency ?? "SAR";

  async function handleBook() {
    if (totalItems === 0) return;
    setBooking(true);
    setError(null);

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      // Matches the web app's guest-mode TicketSelector: sign the visitor
      // in anonymously (rides the same handle_new_user() trigger + RLS as
      // a real account) instead of bouncing them to /login, so a first-time
      // visitor can book without creating an account first.
      const { error: guestError } = await continueAsGuest();
      if (guestError) {
        setBooking(false);
        router.push("/login");
        return;
      }
    }

    const items = Object.entries(quantities)
      .filter(([, qty]) => qty > 0)
      .map(([ticket_type_id, quantity]) => ({ ticket_type_id, quantity }));

    // Same RPC the web app's /api/bookings route calls — calling it
    // directly here (rather than through a Next.js API route, which
    // mobile has no cookie session for) still goes through the one
    // atomic, stock-locking function, so booking correctness is
    // identical on both surfaces.
    const { data, error: rpcError } = await supabase.rpc("create_bookings", { items });

    setBooking(false);
    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    const created = (data as { id: string }[] | null)?.[0];
    if (created) router.replace(`/bookings/${created.id}`);
  }

  if (loading) {
    return (
      <View style={[styles.screen, { alignItems: "center", justifyContent: "center" }]}>
        <ActivityIndicator color={colors.gold} />
      </View>
    );
  }

  if (!event) {
    return (
      <View style={[styles.screen, { alignItems: "center", justifyContent: "center", padding: 20 }]}>
        <Text style={styles.subtle}>This event isn&apos;t available anymore.</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ paddingBottom: 40 }}>
      {event.cover_image && (
        <Image source={{ uri: event.cover_image }} style={{ width: "100%", height: 200 }} />
      )}
      <View style={{ padding: 20, gap: 14 }}>
        <Text style={[styles.h1, { fontSize: 22 }]}>{event.title_en}</Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Calendar size={14} color={colors.inkFaint} />
          <Text style={styles.subtle}>{new Date(event.starts_at).toLocaleString()}</Text>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <MapPin size={14} color={colors.inkFaint} />
          <Text style={styles.subtle}>{event.venue_name ? `${event.venue_name}, ` : ""}{event.venue_city}</Text>
        </View>
        {event.description_en && <Text style={{ color: colors.ink, fontSize: 14, lineHeight: 21 }}>{event.description_en}</Text>}

        <View style={[styles.card, { marginTop: 10 }]}>
          <Text style={{ fontWeight: "700", color: colors.ink, marginBottom: 12 }}>Book your tickets</Text>
          {error && <Text style={styles.errorText}>{error}</Text>}
          {available.length === 0 && (
            <View style={{ alignItems: "center", paddingVertical: 16 }}>
              <Ticket size={28} color={colors.inkFaint} />
              <Text style={[styles.subtle, { marginTop: 8 }]}>No tickets available yet</Text>
            </View>
          )}
          {available.map((tt) => {
            const qty = quantities[tt.id] ?? 0;
            const remaining = tt.total_quantity - tt.sold_quantity;
            return (
              <View
                key={tt.id}
                style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.border }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.ink, fontWeight: "600" }}>{tt.name_en}</Text>
                  <Text style={{ color: colors.gold, fontWeight: "600", marginTop: 2 }}>{money(tt.price, tt.currency)}</Text>
                </View>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <Pressable
                    onPress={() => updateQuantity(tt.id, -1, remaining)}
                    disabled={qty === 0}
                    style={[styles.outlineButton, { width: 32, height: 32, paddingVertical: 0 }, qty === 0 && styles.disabled]}
                  >
                    <Minus size={14} color={colors.ink} />
                  </Pressable>
                  <Text style={{ width: 20, textAlign: "center", fontWeight: "600", color: colors.ink }}>{qty}</Text>
                  <Pressable
                    onPress={() => updateQuantity(tt.id, 1, remaining)}
                    disabled={qty >= Math.min(MAX_PER_TICKET_TYPE, remaining)}
                    style={[styles.outlineButton, { width: 32, height: 32, paddingVertical: 0 }, qty >= Math.min(MAX_PER_TICKET_TYPE, remaining) && styles.disabled]}
                  >
                    <Plus size={14} color={colors.ink} />
                  </Pressable>
                </View>
              </View>
            );
          })}

          {totalItems > 0 && (
            <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 14, marginBottom: 10 }}>
              <Text style={styles.subtle}>{totalItems} ticket{totalItems > 1 ? "s" : ""}</Text>
              <Text style={{ fontWeight: "700", color: colors.ink }}>{money(totalAmount, currency)}</Text>
            </View>
          )}

          <Pressable
            onPress={handleBook}
            disabled={totalItems === 0 || booking}
            style={[styles.goldButton, (totalItems === 0 || booking) && styles.disabled]}
          >
            {booking ? (
              <ActivityIndicator color={colors.midnight} />
            ) : (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Lock size={14} color={colors.midnight} />
                <Text style={styles.goldButtonText}>{totalItems === 0 ? "Select tickets" : "Book now"}</Text>
              </View>
            )}
          </Pressable>
        </View>
      </View>
    </ScrollView>
  );
}
