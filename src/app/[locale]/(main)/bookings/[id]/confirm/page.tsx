import { createClient } from "@/lib/supabase/server";
import { notFound } from "next/navigation";
import { getLocale } from "next-intl/server";
import { CheckCircle, Calendar, MapPin, Download, CalendarPlus, Clock, XCircle } from "lucide-react";
import Navbar from "@/components/layout/Navbar";
import { Link } from "@/i18n/routing";
import ShareButton from "@/components/bookings/ShareButton";
import PayNowButton from "@/components/bookings/PayNowButton";
import SnapEventTracker from "@/components/analytics/SnapEventTracker";
import { formatDateTime, formatCurrency } from "@/lib/utils";
import QRCode from "qrcode";

interface ConfirmPageProps {
  params: Promise<{ locale: string; id: string }>;
}

export default async function BookingConfirmPage({ params }: ConfirmPageProps) {
  const { id } = await params;
  const locale = await getLocale();
  const supabase = await createClient();
  const isRTL = locale === "ar";

  const { data: booking } = await supabase
    .from("bookings")
    .select(`
      *,
      ticket_types(name_ar, name_en, price, currency),
      events(title_ar, title_en, starts_at, venue_name, venue_city, cover_image)
    `)
    .eq("id", id)
    .single();

  if (!booking) notFound();

  const eventTitle = locale === "ar" ? booking.events.title_ar : booking.events.title_en;
  const ticketName = locale === "ar" ? booking.ticket_types.name_ar : booking.ticket_types.name_en;

  // Real, scannable QR code encoding the booking's check-in code (the same
  // "SNX-..." code already shown as text below it, and in the organizer's
  // attendee list) — rendered server-side as a data URI, no client JS needed.
  const qrDataUrl = booking.qr_code && booking.status === "confirmed"
    ? await QRCode.toDataURL(booking.qr_code, {
        width: 192,
        margin: 1,
        color: { dark: "#1C1A17", light: "#FFFFFF" },
      })
    : null;

  return (
    <div className="min-h-screen bg-brand-warm-white">
      {booking.status === "confirmed" && (
        <SnapEventTracker
          event="PURCHASE"
          params={{
            content_ids: [booking.event_id],
            num_items: booking.quantity,
            price: booking.total_amount,
            currency: booking.currency,
            transaction_id: booking.id,
          }}
          dedupeKey={booking.id}
        />
      )}
      <Navbar />

      <div className="max-w-lg mx-auto px-6 py-12">

        {/* Header — varies with the booking's real payment status. A
            booking only ever reaches 'confirmed' via create_bookings()
            auto-confirming a free (price 0) ticket, or the Lite webhook
            confirming a real payment (see migration 036 and
            src/app/api/payments/lite/webhook/route.ts) — never from the
            payer simply landing on this page, which Lite's own docs say
            isn't authoritative. */}
        {booking.status === "pending" && (
          <div className="text-center mb-8">
            <div className="w-16 h-16 rounded-full bg-amber-50 flex items-center justify-center mx-auto mb-4">
              <Clock size={32} className="text-amber-500" />
            </div>
            <h1 className="text-2xl font-medium text-brand-midnight mb-2">
              {isRTL ? "أتم الدفع لتأكيد حجزك" : "Complete payment to confirm your booking"}
            </h1>
            <p className="text-sm text-brand-ink/60">
              {isRTL
                ? "تذكرتك محجوزة مؤقتًا — ستصلك تفاصيلها بعد إتمام الدفع"
                : "Your ticket is held for now — you'll get the full details once payment goes through"}
            </p>
          </div>
        )}
        {booking.status === "confirmed" && (
          <div className="text-center mb-8">
            <div className="w-16 h-16 rounded-full bg-green-50 flex items-center justify-center mx-auto mb-4">
              <CheckCircle size={32} className="text-green-500" />
            </div>
            <h1 className="text-2xl font-medium text-brand-midnight mb-2">
              {isRTL ? "تم الحجز بنجاح!" : "Booking confirmed!"}
            </h1>
            <p className="text-sm text-brand-ink/60">
              {isRTL
                ? "سيتم إرسال تفاصيل تذكرتك إلى بريدك الإلكتروني"
                : "Your ticket details will be sent to your email"}
            </p>
          </div>
        )}
        {(booking.status === "cancelled" || booking.status === "refunded") && (
          <div className="text-center mb-8">
            <div className="w-16 h-16 rounded-full bg-black/5 flex items-center justify-center mx-auto mb-4">
              <XCircle size={32} className="text-brand-ink/40" />
            </div>
            <h1 className="text-2xl font-medium text-brand-midnight mb-2">
              {booking.status === "refunded"
                ? (isRTL ? "تم استرداد هذا الحجز" : "This booking was refunded")
                : (isRTL ? "تم إلغاء هذا الحجز" : "This booking was cancelled")}
            </h1>
          </div>
        )}

        {/* Ticket card */}
        <div className="bg-white rounded-2xl border border-black/5 overflow-hidden mb-6">

          {/* Event cover */}
          {booking.events.cover_image && (
            <div className="h-32 overflow-hidden">
              <img
                src={booking.events.cover_image}
                alt={eventTitle}
                className="w-full h-full object-cover"
              />
            </div>
          )}

          <div className="p-5">
            <h2 className="font-medium text-brand-midnight text-base mb-4">{eventTitle}</h2>

            <div className="space-y-2.5 mb-4">
              <div className="flex items-center gap-2.5 text-sm text-brand-ink/60">
                <Calendar size={14} className="text-brand-gold shrink-0" />
                <span>{formatDateTime(booking.events.starts_at, isRTL ? "ar-SA" : "en-US")}</span>
              </div>
              <div className="flex items-center gap-2.5 text-sm text-brand-ink/60">
                <MapPin size={14} className="text-brand-gold shrink-0" />
                <span>{booking.events.venue_name} {booking.events.venue_city}</span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-brand-ink/50">{isRTL ? "نوع التذكرة" : "Ticket type"}</span>
                <span className="font-medium text-brand-midnight">{ticketName}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-brand-ink/50">{isRTL ? "العدد" : "Quantity"}</span>
                <span className="font-medium text-brand-midnight">{booking.quantity}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-brand-ink/50">{isRTL ? "المبلغ الإجمالي" : "Total"}</span>
                <span className="font-medium text-brand-gold">
                  {booking.total_amount === 0
                    ? (isRTL ? "مجاني" : "Free")
                    : formatCurrency(booking.total_amount, booking.currency, isRTL ? "ar-SA" : "en-US")}
                </span>
              </div>
            </div>

            {booking.status === "confirmed" && (
              <div className="mt-5 pt-4 border-t border-black/5 text-center">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={isRTL ? "رمز الاستجابة السريعة للتذكرة" : "Ticket QR code"}
                    className="w-24 h-24 rounded-xl mx-auto mb-2 border border-black/5"
                  />
                ) : (
                  <div className="w-24 h-24 bg-brand-sand rounded-xl mx-auto flex items-center justify-center mb-2">
                    <div className="text-xs text-brand-ink/30 text-center leading-tight">
                      {isRTL ? "جارٍ التجهيز" : "Preparing…"}
                    </div>
                  </div>
                )}
                <p className="text-xs text-brand-ink/40 font-mono">{booking.qr_code}</p>
              </div>
            )}
          </div>
        </div>

        {/* Actions — a pending booking gets a pay button instead of
            ticket actions, since there's no real ticket to download or
            calendar entry worth adding until payment actually clears. */}
        {booking.status === "pending" && (
          <PayNowButton bookingId={id} isRTL={isRTL} />
        )}
        {booking.status === "confirmed" && (
          <div className="flex gap-3">
            {booking.qr_code && (
              <a
                href={`/api/bookings/${id}/ticket`}
                download
                className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl border border-black/10 bg-white text-sm text-brand-ink/70 hover:bg-brand-sand transition-colors"
              >
                <Download size={15} />
                {isRTL ? "تحميل" : "Download"}
              </a>
            )}
            <a
              href={`/api/bookings/${id}/calendar.ics`}
              className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl border border-black/10 bg-white text-sm text-brand-ink/70 hover:bg-brand-sand transition-colors"
            >
              <CalendarPlus size={15} />
              {isRTL ? "أضف للتقويم" : "Add to calendar"}
            </a>
            <ShareButton title={eventTitle} isRTL={isRTL} />
          </div>
        )}

        <Link
          href="/events"
          className="block text-center text-sm text-brand-gold hover:underline mt-5"
        >
          {isRTL ? "← استكشف المزيد من الفعاليات" : "← Explore more events"}
        </Link>

      </div>
    </div>
  );
}
