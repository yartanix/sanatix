import { createClient } from "@/lib/supabase/server";
import { getLocale } from "next-intl/server";
import { redirect } from "next/navigation";
import { Link } from "@/i18n/routing";
import { MessageSquare, Star, BadgeCheck, Store, AlertTriangle } from "lucide-react";

export const metadata = { title: "Supplier Hub - Sanatix" };

export default async function VendorDashboard() {
  const supabase = await createClient();
  const locale = await getLocale();
  const isRTL = locale === "ar";
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/" + locale + "/login");

  const { data: vendor } = await supabase
    .from("vendors")
    .select("id, name_ar, name_en, is_verified, rating, review_count")
    .eq("owner_id", user.id)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  let newInquiries = 0;
  let overdueInquiries = 0;
  if (vendor) {
    // A "new" inquiry sitting unanswered for 48h+ is a real responsiveness
    // problem for an organizer waiting on a reply — not just surfaced as
    // the same flat "new" count as a one-minute-old one. Fetched as rows
    // (not a second count query) since the count is already small enough
    // (vendor inquiry volume) that computing both from one query beats a
    // second round trip.
    const { data: newRows } = await supabase
      .from("vendor_inquiries")
      .select("created_at")
      .eq("vendor_id", vendor.id)
      .eq("status", "new");
    newInquiries = newRows?.length ?? 0;
    const overdueBefore = Date.now() - 48 * 60 * 60 * 1000;
    overdueInquiries = (newRows ?? []).filter((r) => new Date(r.created_at).getTime() < overdueBefore).length;
  }

  if (!vendor) {
    return (
      <div className="max-w-xl">
        <div className="bg-white rounded-2xl border border-black/5 p-8 text-center">
          <Store size={28} className="mx-auto text-brand-ink/30 mb-3" />
          <h1 className="text-lg font-semibold text-brand-midnight mb-1">
            {isRTL ? "لا يوجد ملف تجاري بعد" : "No vendor profile yet"}
          </h1>
          <p className="text-sm text-brand-ink/50">
            {isRTL
              ? "تواصل مع فريق سناتيكس لإضافة نشاطك التجاري كمورد."
              : "Contact the Sanatix team to get your business added as a vendor."}
          </p>
        </div>
      </div>
    );
  }

  const name = isRTL ? vendor.name_ar : vendor.name_en;

  return (
    <div className="space-y-8">
      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-semibold text-brand-midnight">{name}</h1>
          {vendor.is_verified && <BadgeCheck size={18} className="text-emerald-500" />}
        </div>
        <p className="text-sm text-brand-ink/50 mt-1">
          {isRTL ? "مرحبًا بك في لوحة تحكم المورد" : "Welcome to your supplier dashboard"}
        </p>
      </div>

      {overdueInquiries > 0 && (
        <Link
          href="/vendor/inquiries"
          className="flex items-center gap-3 bg-amber-50 border border-amber-200 rounded-2xl p-4 hover:bg-amber-100/70 transition-colors"
        >
          <AlertTriangle size={18} className="text-amber-600 shrink-0" />
          <p className="text-sm text-amber-800">
            {isRTL
              ? `لديك ${overdueInquiries} استفسار بلا رد منذ أكثر من 48 ساعة — عملاء محتملون قد ينتقلون إلى مورد آخر.`
              : `${overdueInquiries} ${overdueInquiries === 1 ? "inquiry has" : "inquiries have"} gone unanswered for 48h+ — potential customers may move on to another vendor.`}
          </p>
        </Link>
      )}

      <div className="grid grid-cols-3 gap-4">
        <Link href="/vendor/inquiries" className="bg-white rounded-2xl border border-black/5 p-5 hover:border-brand-gold/30 transition-colors">
          <div className="flex items-center justify-between mb-2">
            <MessageSquare size={16} className="text-brand-gold" />
            {newInquiries > 0 && (
              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-brand-gold/15 text-brand-gold">
                {isRTL ? "جديد" : "NEW"}
              </span>
            )}
          </div>
          <p className="text-2xl font-semibold text-brand-midnight">{newInquiries}</p>
          <p className="text-xs text-brand-ink/50 mt-1">{isRTL ? "استفسارات جديدة" : "New inquiries"}</p>
        </Link>

        <Link href="/vendor/reviews" className="bg-white rounded-2xl border border-black/5 p-5 hover:border-brand-gold/30 transition-colors">
          <Star size={16} className="text-amber-500 mb-2" />
          <p className="text-2xl font-semibold text-brand-midnight">{vendor.rating ? Number(vendor.rating).toFixed(1) : "—"}</p>
          <p className="text-xs text-brand-ink/50 mt-1">
            {isRTL ? `${vendor.review_count} تقييم` : `${vendor.review_count} reviews`}
          </p>
        </Link>

        <Link href="/vendor/profile" className="bg-white rounded-2xl border border-black/5 p-5 hover:border-brand-gold/30 transition-colors">
          <Store size={16} className="text-blue-500 mb-2" />
          <p className="text-sm font-semibold text-brand-midnight">
            {vendor.is_verified ? (isRTL ? "موثّق" : "Verified") : (isRTL ? "قيد المراجعة" : "Pending review")}
          </p>
          <p className="text-xs text-brand-ink/50 mt-1">{isRTL ? "تعديل الملف التجاري" : "Edit vendor profile"}</p>
        </Link>
      </div>
    </div>
  );
}
