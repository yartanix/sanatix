"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Bell } from "lucide-react";
import { Link } from "@/i18n/routing";
import { createClient } from "@/lib/supabase/client";

interface NotificationRow {
  id: string;
  type: string;
  title: string;
  body: string;
  data: Record<string, unknown>;
  read_at: string | null;
  created_at: string;
}

// Polling, not realtime (deliberate — see migration 026's comment): a
// 45s interval is frequent enough that an unread badge feels live without
// adding a persistent websocket subscription to every signed-in page load.
const POLL_INTERVAL_MS = 45_000;

// Where a notification's data points, so clicking one is useful rather
// than just dismissing it. Keyed by the same `type` strings the server
// writes in src/lib/notifications/notify-user.ts call sites.
function hrefFor(n: NotificationRow, isRTL: boolean): string {
  const vendorId = n.data?.vendorId as string | undefined;
  const inquiryId = n.data?.inquiryId as string | undefined;
  const eventId = n.data?.eventId as string | undefined;
  switch (n.type) {
    case "vendor_inquiry":
      return "/vendor/inquiries";
    case "vendor_inquiry_response":
      return inquiryId ? "/dashboard" : "/dashboard";
    case "vendor_review":
      return "/vendor/reviews";
    case "favorite_event_reminder":
      return eventId ? `/events/${eventId}` : "/favorites";
    default:
      return vendorId ? `/vendors/${vendorId}` : (isRTL ? "/ar" : "/en");
  }
}

export default function NotificationBell({ isRTL }: { isRTL: boolean }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationRow[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications?limit=20");
      if (!res.ok) return;
      const json = await res.json();
      setItems(json.notifications ?? []);
      setUnreadCount(json.unreadCount ?? 0);
    } catch {
      // Best-effort — a failed poll just tries again next interval.
    }
  }, []);

  useEffect(() => {
    refresh();
    const interval = setInterval(refresh, POLL_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [refresh]);

  // Also refresh whenever auth state changes (sign-in/out), so the badge
  // doesn't keep showing a previous session's count.
  useEffect(() => {
    const supabase = createClient();
    const { data: subscription } = supabase.auth.onAuthStateChange(() => refresh());
    return () => subscription.subscription.unsubscribe();
  }, [refresh]);

  useEffect(() => {
    if (!open) return;
    function handleClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [open]);

  async function markOneRead(id: string) {
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, read_at: new Date().toISOString() } : n)));
    setUnreadCount((c) => Math.max(0, c - 1));
    try {
      await fetch(`/api/notifications/${id}`, { method: "PATCH" });
    } catch {
      // Best-effort — next poll reconciles if this failed.
    }
  }

  async function markAllRead() {
    setItems((prev) => prev.map((n) => ({ ...n, read_at: n.read_at ?? new Date().toISOString() })));
    setUnreadCount(0);
    try {
      await fetch("/api/notifications/read-all", { method: "POST" });
    } catch {
      // Best-effort — next poll reconciles if this failed.
    }
  }

  async function toggleOpen() {
    const next = !open;
    setOpen(next);
    if (next) {
      setLoading(true);
      await refresh();
      setLoading(false);
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={toggleOpen}
        aria-label={isRTL ? "الإشعارات" : "Notifications"}
        aria-expanded={open}
        className="relative flex items-center text-brand-warm-white/75 hover:text-brand-warm-white transition-colors p-1.5 -m-1.5 rounded-lg"
      >
        <Bell size={17} />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -end-0.5 min-w-[16px] h-4 px-1 flex items-center justify-center rounded-full bg-brand-gold text-brand-midnight text-[10px] font-bold leading-none">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          className={`absolute ${isRTL ? "start-0" : "end-0"} mt-3 w-80 max-w-[90vw] bg-white rounded-2xl border border-black/5 shadow-xl overflow-hidden z-50`}
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-black/5">
            <span className="text-sm font-semibold text-brand-midnight">
              {isRTL ? "الإشعارات" : "Notifications"}
            </span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="text-xs text-brand-gold font-medium hover:underline"
              >
                {isRTL ? "تحديد الكل كمقروء" : "Mark all read"}
              </button>
            )}
          </div>

          <div className="max-h-96 overflow-y-auto">
            {loading && items.length === 0 ? (
              <p className="px-4 py-8 text-center text-xs text-brand-ink/40">
                {isRTL ? "جارٍ التحميل..." : "Loading..."}
              </p>
            ) : items.length === 0 ? (
              <p className="px-4 py-8 text-center text-xs text-brand-ink/40">
                {isRTL ? "لا توجد إشعارات بعد" : "No notifications yet"}
              </p>
            ) : (
              items.map((n) => (
                <Link
                  key={n.id}
                  href={hrefFor(n, isRTL)}
                  onClick={() => {
                    if (!n.read_at) markOneRead(n.id);
                    setOpen(false);
                  }}
                  className={`block px-4 py-3 border-b border-black/[0.03] last:border-0 hover:bg-black/[0.02] transition-colors ${
                    !n.read_at ? "bg-brand-gold/[0.04]" : ""
                  }`}
                >
                  <div className="flex items-start gap-2">
                    {!n.read_at && <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-brand-gold shrink-0" />}
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-brand-midnight truncate">{n.title}</p>
                      <p className="text-xs text-brand-ink/55 mt-0.5 line-clamp-2">{n.body}</p>
                    </div>
                  </div>
                </Link>
              ))
            )}
          </div>

          <Link
            href="/notifications"
            onClick={() => setOpen(false)}
            className="block text-center text-xs text-brand-gold font-medium py-2.5 border-t border-black/5 hover:bg-black/[0.02] transition-colors"
          >
            {isRTL ? "عرض الكل" : "See all"}
          </Link>
        </div>
      )}
    </div>
  );
}
