"use client";

import { useEffect, useState } from "react";
import { Bell } from "lucide-react";
import { Link } from "@/i18n/routing";
import { formatDate } from "@/lib/utils";

interface NotificationRow {
  id: string;
  type: string;
  title: string;
  body: string;
  data: Record<string, unknown>;
  read_at: string | null;
  created_at: string;
}

function hrefFor(n: NotificationRow): string {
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
      return "/";
  }
}

export default function NotificationsList({ isRTL }: { isRTL: boolean }) {
  const [items, setItems] = useState<NotificationRow[]>([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetch(`/api/notifications?page=${page}&limit=20`)
      .then((res) => res.json())
      .then((json) => {
        if (cancelled) return;
        setItems(json.notifications ?? []);
        setPages(json.pages ?? 1);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [page]);

  async function markOneRead(id: string) {
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, read_at: new Date().toISOString() } : n)));
    try {
      await fetch(`/api/notifications/${id}`, { method: "PATCH" });
    } catch {
      // Best-effort — a stale read state here just corrects itself on next load.
    }
  }

  if (loading && items.length === 0) {
    return <p className="text-sm text-brand-ink/40 text-center py-16">{isRTL ? "جارٍ التحميل..." : "Loading..."}</p>;
  }

  if (items.length === 0) {
    return (
      <div className="text-center py-16">
        <div className="w-16 h-16 rounded-2xl bg-brand-sand flex items-center justify-center mx-auto mb-4">
          <Bell size={24} className="text-brand-ink/30" />
        </div>
        <p className="text-brand-ink/50">{isRTL ? "لا توجد إشعارات بعد" : "No notifications yet"}</p>
      </div>
    );
  }

  return (
    <div>
      <div className="space-y-3">
        {items.map((n) => (
          <Link
            key={n.id}
            href={hrefFor(n)}
            onClick={() => {
              if (!n.read_at) markOneRead(n.id);
            }}
            className={`block bg-white rounded-2xl border border-black/5 p-4 hover:shadow-md transition-shadow ${
              !n.read_at ? "border-brand-gold/20" : ""
            }`}
          >
            <div className="flex items-start gap-2">
              {!n.read_at && <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-brand-gold shrink-0" />}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-brand-midnight">{n.title}</p>
                <p className="text-xs text-brand-ink/55 mt-0.5">{n.body}</p>
                <p className="text-[10px] text-brand-ink/35 mt-1.5">
                  {formatDate(n.created_at, isRTL ? "ar-SA" : "en-US")}
                </p>
              </div>
            </div>
          </Link>
        ))}
      </div>

      {pages > 1 && (
        <div className="flex items-center justify-center gap-3 mt-6">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="text-xs text-brand-ink/60 disabled:opacity-30 hover:text-brand-midnight"
          >
            {isRTL ? "السابق" : "Previous"}
          </button>
          <span className="text-xs text-brand-ink/40">
            {page} / {pages}
          </span>
          <button
            type="button"
            disabled={page >= pages}
            onClick={() => setPage((p) => Math.min(pages, p + 1))}
            className="text-xs text-brand-ink/60 disabled:opacity-30 hover:text-brand-midnight"
          >
            {isRTL ? "التالي" : "Next"}
          </button>
        </div>
      )}
    </div>
  );
}
