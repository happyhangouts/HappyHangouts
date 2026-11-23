import React from "react";
import { Bell, CheckCheck } from "lucide-react";
import {
  NotificationRecord,
  markAllNotificationsRead,
  markNotificationRead,
} from "../lib/notifications";

interface NotificationsCenterProps {
  notifications: NotificationRecord[];
  title?: string;
}

export default function NotificationsCenter({
  notifications,
  title = "Live Notifications",
}: NotificationsCenterProps) {
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <div className="bg-white border border-[#0A2EB8]/15 rounded-2xl p-5 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-[#F3F7FF] text-[#0A2EB8] flex items-center justify-center relative">
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#FFC83D] text-[#0B1230] text-[10px] font-extrabold flex items-center justify-center">
                {unreadCount}
              </span>
            )}
          </div>
          <div>
            <h3 className="font-display text-sm sm:text-base font-bold text-[#0B1230]">
              {title}
            </h3>
            <p className="text-[11px] text-[#475569]">
              {unreadCount > 0
                ? `${unreadCount} unread update(s)`
                : "All caught up"}
            </p>
          </div>
        </div>

        {unreadCount > 0 && (
          <button
            type="button"
            onClick={() => markAllNotificationsRead(notifications)}
            className="px-3 py-1.5 rounded-lg border border-[#0A2EB8]/20 text-[11px] font-bold text-[#0A2EB8] hover:bg-[#F3F7FF] inline-flex items-center gap-1 cursor-pointer"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            <span>Mark all read</span>
          </button>
        )}
      </div>

      {notifications.length === 0 ? (
        <p className="text-xs text-[#475569] py-2">
          Booking alerts, proposal updates, and confirmation notifications appear here automatically in real time.
        </p>
      ) : (
        <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
          {notifications.slice(0, 8).map((n) => (
            <div
              key={n.notificationId}
              className={`p-3 rounded-xl border text-xs flex items-start justify-between gap-3 ${
                n.isRead
                  ? "bg-slate-50/70 border-slate-200 text-[#475569]"
                  : "bg-[#F3F7FF] border-[#0A2EB8]/25 text-[#0B1230]"
              }`}
            >
              <div className="space-y-0.5">
                <p className="font-bold">{n.title}</p>
                <p className="text-[11px] leading-relaxed opacity-90">{n.body}</p>
              </div>
              {!n.isRead && (
                <button
                  type="button"
                  onClick={() => markNotificationRead(n.notificationId)}
                  className="text-[11px] font-bold text-[#0A2EB8] hover:underline shrink-0 cursor-pointer"
                >
                  Read
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
