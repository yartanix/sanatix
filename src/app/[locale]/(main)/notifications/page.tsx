import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import Navbar from "@/components/layout/Navbar";
import NotificationsList from "@/components/notifications/NotificationsList";

export const metadata = { title: "Notifications - Sanatix" };

// A full, paginated version of the same feed NotificationBell shows in a
// dropdown (src/components/layout/NotificationBell.tsx) — this is the
// "see all" destination, and what the mobile hamburger menu's
// Notifications link points to, since a desktop-nav dropdown has nowhere
// sensible to live on a small screen.
export default async function NotificationsPage() {
  const locale = await getLocale();
  const supabase = await createClient();
  const isRTL = locale === "ar";

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/${locale}/login?next=/${locale}/notifications`);

  return (
    <div className="min-h-screen bg-brand-warm-white">
      <Navbar />
      <div className="max-w-2xl mx-auto px-6 py-10">
        <h1 className="text-2xl font-medium text-brand-midnight mb-8">
          {isRTL ? "الإشعارات" : "Notifications"}
        </h1>
        <NotificationsList isRTL={isRTL} />
      </div>
    </div>
  );
}
