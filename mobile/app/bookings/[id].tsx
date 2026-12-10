import { useCallback, useState } from "react";
import { View, Text, Pressable, ActivityIndicator } from "react-native";
import { useLocalSearchParams, useFocusEffect } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { CheckCircle, Clock, CreditCard, RefreshCw } from "lucide-react-native";
import { supabase, SITE_URL } from "@/lib/supabase";
import { styles, colors } from "@/lib/styles";
import type { Booking, SanatixEvent, TicketType } from "@/lib/types";

/**
 * Mobile counterpart to src/app/[locale]/(main)/bookings/[id]/confirm —
 * same underlying data (a `bookings` row), same rule for what counts as
 * paid: a booking only ever moves to 'confirmed' via create_bookings()
 * auto-confirming a free ticket, or the Lite webhook
 * (src/app/api/payments/lite/webhook/route.ts) confirming a real
 * payment. Landing back in the app from the browser is never treated as
 * confirmation on its own — the user has to pull to refresh / reopen
 * this screen, which re-reads the booking row directly from Supabase
 * (the same row the webhook just updated), same as web reloading the
 * confirm page would.
 */
export default function BookingStatusScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [booking, setBooking] = useState<Booking | null>(null);
  const [event, setEvent] = useState<SanatixEvent | null>(null);
  const [ticket, setTicket] = useState<TicketType | null>(null);
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data: b } = await supabase.from("bookings").select("*").eq("id", id).single();
    if (b) {
      setBooking(b as Booking);
      const [{ data: ev }, { data: tt }] = await Promise.all([
        supabase.from("events").select("*").eq("id", (b as Booking).event_id).single(),
        supabase.from("ticket_types").select("*").eq("id", (b as Booking).ticket_type_id).single(),
      ]);
      setEvent((ev as SanatixEvent) ?? null);
      setTicket((tt as TicketType) ?? null);
    }
    setLoading(false);
  }, [id]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function payNow() {
    if (!booking) return;
    setPaying(true);
    setError(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("Please log in again");

      // The checkout session itself has to be created server-side (it
      // calls Lite with a secret API key — see src/lib/payments) —
      // mobile has no cookie session for sanatix.net, so the access
      // token from this device's own Supabase session is sent as a
      // bearer header instead (src/lib/supabase/apiAuth.ts accepts
      // either).
      const res = await fetch(`${SITE_URL}/api/bookings/${booking.id}/checkout`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          "x-sanatix-locale": "en",
        },
      });
      const result = await res.json();
      if (!res.ok || !result.redirectUrl) {
        throw new Error(result.error ?? "Could not start checkout");
      }
      // Opens Lite's hosted checkout page in a secure in-app browser tab
      // (Safari View Controller / Chrome Custom Tab) rather than the
      // app's own WebView, which is the right place for anyone to be
      // entering card details. The success/failure redirect lands on
      // the web confirm page (same SITE_URL as web users see) — the
      // buyer then returns to the app and refreshes this screen.
      await WebBrowser.openBrowserAsync(result.redirectUrl as string);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start checkout");
    } finally {
      setPaying(false);
    }
  }

  if (loading) {
    return (
      <View style={[styles.screen, { alignItems: "center", justifyContent: "center" }]}>
        <ActivityIndicator color={colors.gold} />
      </View>
    );
  }

  if (!booking) {
    return (
      <View style={[styles.screen, { alignItems: "center", justifyContent: "center", padding: 20 }]}>
        <Text style={styles.subtle}>Booking not found.</Text>
      </View>
    );
  }

  const isPending = booking.status === "pending";
  const isConfirmed = booking.status === "confirmed";

  return (
    <View style={[styles.screen, { padding: 20, gap: 16 }]}>
      <View style={{ alignItems: "center", marginTop: 20, marginBottom: 10 }}>
        <View
          style={{
            width: 64,
            height: 64,
            borderRadius: 32,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: isConfirmed ? `${colors.success}1A` : `${colors.warning}1A`,
          }}
        >
          {isConfirmed ? <CheckCircle size={30} color={colors.success} /> : <Clock size={30} color={colors.warning} />}
        </View>
        <Text style={[styles.h1, { fontSize: 19, marginTop: 14, textAlign: "center" }]}>
          {isConfirmed ? "You&apos;re all set" : isPending ? "Complete payment to confirm your booking" : booking.status}
        </Text>
        {isPending && (
          <Text style={[styles.subtle, { textAlign: "center", marginTop: 6 }]}>
            Your ticket is held for now — you&apos;ll see it here as confirmed once payment goes through
          </Text>
        )}
      </View>

      {event && (
        <View style={styles.card}>
          <Text style={{ fontWeight: "700", color: colors.ink }}>{event.title_en}</Text>
          <Text style={[styles.subtle, { marginTop: 4 }]}>{event.venue_city}</Text>
          {ticket && (
            <Text style={[styles.subtle, { marginTop: 10 }]}>
              {booking.quantity} × {ticket.name_en} — {booking.total_amount.toFixed(2)} {booking.currency}
            </Text>
          )}
          {isConfirmed && booking.qr_code && (
            <Text style={{ marginTop: 10, fontFamily: "monospace", color: colors.ink }}>{booking.qr_code}</Text>
          )}
        </View>
      )}

      {error && <Text style={styles.errorText}>{error}</Text>}

      {isPending && booking.total_amount > 0 && (
        <Pressable onPress={payNow} disabled={paying} style={[styles.goldButton, paying && styles.disabled]}>
          {paying ? (
            <ActivityIndicator color={colors.midnight} />
          ) : (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <CreditCard size={16} color={colors.midnight} />
              <Text style={styles.goldButtonText}>Pay now</Text>
            </View>
          )}
        </Pressable>
      )}

      {isPending && (
        <Pressable onPress={load} style={styles.outlineButton}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <RefreshCw size={14} color={colors.ink} />
            <Text style={styles.outlineButtonText}>I&apos;ve paid — refresh status</Text>
          </View>
        </Pressable>
      )}
    </View>
  );
}
