"use client";

import { useTranslations, useLocale } from "next-intl";
import { Link, useRouter, usePathname } from "@/i18n/routing";
import { Menu, X, Globe, LayoutDashboard, LogOut, ShieldCheck, PartyPopper, Users, Ticket } from "lucide-react";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { User } from "@supabase/supabase-js";
import NotificationBell from "@/components/layout/NotificationBell";
import { isGuestUser } from "@/lib/supabase/guest";

export default function Navbar() {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  const isRTL = locale === "ar";
  const isGuest = isGuestUser(user);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => setUser(data.user));
    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });
    return () => subscription.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) { setIsAdmin(false); return; }
    const supabase = createClient();
    supabase.from("profiles").select("role").eq("id", user.id).single().then(({ data }) => {
      setIsAdmin(data?.role === "admin");
    });
  }, [user]);

  async function handleLogout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    setUser(null);
    router.push("/");
  }

  function toggleLocale() {
    router.replace(pathname, { locale: locale === "ar" ? "en" : "ar" });
  }

  // The page someone is on is marked with aria-current, which both tells a
  // screen reader "current page" and is the hook the highlight is styled on.
  const isCurrent = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  const navLinks = [
    { href: "/events",       label: t("nav.events") },
    { href: "/venues",       label: t("nav.venues") },
    { href: "/vendors",      label: t("nav.vendors") },
    { href: "/organizers",   label: t("nav.organizers") },
    // Crowdfunding isn't active yet (no live campaigns/payment flow) —
    // flagged with a "Soon" badge rather than hidden, so the nav still
    // shows the full scope of the product.
    { href: "/crowdfunding", label: t("nav.crowdfunding"), soon: true },
  ];

  const soonBadge = (
    <span className="text-[9px] font-bold uppercase tracking-wider text-brand-gold border border-brand-gold/40 rounded-full px-1.5 py-[1px] leading-none shrink-0">
      {isRTL ? "قريباً" : "Soon"}
    </span>
  );

  return (
    <nav aria-label={t("common.mainNav")} className="sticky top-0 z-50 bg-brand-midnight/80 backdrop-blur-xl border-b border-white/[0.08]">
      <div className="max-w-6xl mx-auto px-6 py-3.5 flex items-center justify-between">

        {/* Logo */}
        <Link href="/" className="flex items-center gap-2.5 shrink-0">
          <svg width="28" height="28" viewBox="0 0 34 34" fill="none" aria-hidden="true">
            <defs>
              <filter id="navGlow" x="-60%" y="-60%" width="220%" height="220%">
                <feGaussianBlur stdDeviation="1.4" result="b" />
                <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
              </filter>
            </defs>
            <g filter="url(#navGlow)">
              <circle cx="6"  cy="28" r="3"   fill="#C8973A" opacity="0.5"/>
              <circle cx="16" cy="18" r="4.5" fill="#C8973A" opacity="0.78"/>
              <circle cx="28" cy="6"  r="6"   fill="#C8973A"/>
              <circle cx="28" cy="6"  r="10"  stroke="#C8973A" strokeWidth="0.75" opacity="0.3" strokeDasharray="2.5 2"/>
              <line x1="9"  y1="26" x2="13" y2="21" stroke="#C8973A" strokeWidth="0.85" opacity="0.5"/>
              <line x1="19" y1="15" x2="23" y2="10" stroke="#C8973A" strokeWidth="0.85" opacity="0.5"/>
            </g>
          </svg>
          <span className="text-lg font-medium tracking-tight text-brand-warm-white">sanatix</span>
        </Link>

        {/* Desktop links */}
        <div className="hidden md:flex items-center gap-7 text-sm text-brand-warm-white/65">
          {navLinks.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              aria-current={isCurrent(l.href) ? "page" : undefined}
              className="flex items-center gap-1.5 hover:text-brand-warm-white transition-colors aria-[current=page]:text-brand-warm-white aria-[current=page]:font-medium"
            >
              {l.label}
              {l.soon && soonBadge}
            </Link>
          ))}
        </div>

        {/* Actions */}
        <div className="hidden md:flex items-center gap-4">
          <Link
            href="/plan-a-party"
            className="flex items-center gap-1.5 text-sm font-semibold text-brand-midnight px-4 py-2 rounded-full bg-gradient-to-br from-brand-gold-light to-brand-gold hover:opacity-90 transition-opacity shadow-[0_8px_24px_-8px_rgba(200,151,58,0.55)]"
          >
            <PartyPopper size={14} />
            {isRTL ? "خطط لحفلة" : "Plan a Party"}
          </Link>
          <button
            type="button"
            onClick={toggleLocale}
            aria-label={isRTL ? "Switch to English" : "التبديل إلى العربية"}
            lang={isRTL ? "en" : "ar"}
            className="flex items-center gap-1.5 text-xs font-medium text-brand-warm-white/70 hover:text-brand-warm-white transition-colors border border-white/15 rounded-full px-3 py-1.5"
          >
            <Globe size={13} aria-hidden="true" />
            {isRTL ? "EN" : "ع"}
          </button>
          {isGuest ? (
            <>
              <Link href="/bookings" className="flex items-center gap-1.5 text-sm text-brand-warm-white/75 hover:text-brand-warm-white transition-colors">
                <Ticket size={15} />
                {isRTL ? "حجوزاتي" : "My Bookings"}
              </Link>
              <span className="text-xs text-brand-warm-white/50 border border-white/15 rounded-full px-3 py-1.5">
                {t("auth.guestBadge")}
              </span>
              <Link
                href="/register"
                className="text-sm font-semibold text-brand-warm-white px-4 py-2 rounded-full border border-white/20 hover:border-white/40 transition-colors"
              >
                {t("auth.guestSaveAccount")}
              </Link>
            </>
          ) : user ? (
            <>
              <NotificationBell isRTL={isRTL} />
              <Link href="/community" className="flex items-center gap-1.5 text-sm text-brand-warm-white/75 hover:text-brand-warm-white transition-colors">
                <Users size={15} />
                {isRTL ? "المجتمع" : "Community"}
              </Link>
              <Link href="/parties" className="flex items-center gap-1.5 text-sm text-brand-warm-white/75 hover:text-brand-warm-white transition-colors">
                <PartyPopper size={15} />
                {isRTL ? "حفلاتي" : "My Parties"}
              </Link>
              <Link href="/dashboard" className="flex items-center gap-1.5 text-sm text-brand-warm-white/75 hover:text-brand-warm-white transition-colors">
                <LayoutDashboard size={15} />
                {isRTL ? "لوحتي" : "Dashboard"}
              </Link>
              {isAdmin && (
                <Link href="/admin" className="flex items-center gap-1.5 text-sm text-brand-warm-white/75 hover:text-brand-warm-white transition-colors">
                  <ShieldCheck size={15} />
                  {isRTL ? "الإدارة" : "Admin"}
                </Link>
              )}
              <button
                onClick={handleLogout}
                className="flex items-center gap-1.5 text-sm text-brand-warm-white/75 hover:text-brand-warm-white transition-colors"
              >
                <LogOut size={15} />
                {t("common.logout")}
              </button>
            </>
          ) : (
            <>
              <Link href="/login" className="text-sm text-brand-warm-white/75 hover:text-brand-warm-white transition-colors">
                {t("common.login")}
              </Link>
              <Link
                href="/register"
                className="text-sm font-semibold text-brand-warm-white px-4 py-2 rounded-full border border-white/20 hover:border-white/40 transition-colors"
              >
                {t("common.register")}
              </Link>
            </>
          )}
        </div>

        {/* Mobile menu toggle */}
        <button
          type="button"
          className="md:hidden text-brand-warm-white p-2 -m-2 rounded-lg"
          aria-label={t("common.menu")}
          aria-expanded={menuOpen}
          aria-controls="mobile-menu"
          onClick={() => setMenuOpen(!menuOpen)}
        >
          {menuOpen ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
        </button>
      </div>

      {/* Mobile menu */}
      {menuOpen && (
        <div id="mobile-menu" className="md:hidden bg-brand-midnight border-t border-white/[0.08] px-6 py-4 space-y-4">
          <Link
            href="/plan-a-party"
            onClick={() => setMenuOpen(false)}
            className="flex items-center justify-center gap-1.5 text-sm font-semibold text-brand-midnight px-4 py-2.5 rounded-full bg-gradient-to-br from-brand-gold-light to-brand-gold"
          >
            <PartyPopper size={14} />
            {isRTL ? "خطط لحفلة" : "Plan a Party"}
          </Link>
          {navLinks.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              aria-current={isCurrent(l.href) ? "page" : undefined}
              className="flex items-center gap-1.5 text-sm text-brand-warm-white/75 hover:text-brand-warm-white aria-[current=page]:text-brand-warm-white aria-[current=page]:font-medium"
              onClick={() => setMenuOpen(false)}
            >
              {l.label}
              {l.soon && soonBadge}
            </Link>
          ))}
          <div className="pt-2 flex items-center gap-3 border-t border-white/[0.08]">
            {isGuest ? (
              <>
                <Link href="/bookings" className="text-sm text-brand-warm-white/75" onClick={() => setMenuOpen(false)}>
                  {isRTL ? "حجوزاتي" : "My Bookings"}
                </Link>
                <Link
                  href="/register"
                  className="text-sm font-semibold text-brand-midnight px-4 py-2 rounded-full bg-gradient-to-br from-brand-gold-light to-brand-gold"
                  onClick={() => setMenuOpen(false)}
                >
                  {t("auth.guestSaveAccount")}
                </Link>
              </>
            ) : user ? (
              <>
                <Link href="/notifications" className="text-sm text-brand-warm-white/75" onClick={() => setMenuOpen(false)}>
                  {isRTL ? "الإشعارات" : "Notifications"}
                </Link>
                <Link href="/community" className="text-sm text-brand-warm-white/75" onClick={() => setMenuOpen(false)}>
                  {isRTL ? "المجتمع" : "Community"}
                </Link>
                <Link href="/parties" className="text-sm text-brand-warm-white/75" onClick={() => setMenuOpen(false)}>
                  {isRTL ? "حفلاتي" : "My Parties"}
                </Link>
                <Link href="/dashboard" className="text-sm text-brand-warm-white/75" onClick={() => setMenuOpen(false)}>
                  {isRTL ? "لوحتي" : "Dashboard"}
                </Link>
                {isAdmin && (
                  <Link href="/admin" className="text-sm text-brand-warm-white/75" onClick={() => setMenuOpen(false)}>
                    {isRTL ? "الإدارة" : "Admin"}
                  </Link>
                )}
                <button
                  onClick={() => { setMenuOpen(false); handleLogout(); }}
                  className="text-sm font-semibold text-brand-midnight px-4 py-2 rounded-full bg-gradient-to-br from-brand-gold-light to-brand-gold"
                >
                  {t("common.logout")}
                </button>
              </>
            ) : (
              <>
                <Link href="/login" className="text-sm text-brand-warm-white/75" onClick={() => setMenuOpen(false)}>{t("common.login")}</Link>
                <Link href="/register" className="text-sm font-semibold text-brand-warm-white px-4 py-2 rounded-full border border-white/20" onClick={() => setMenuOpen(false)}>
                  {t("common.register")}
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </nav>
  );
}
