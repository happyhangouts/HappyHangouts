import React from "react";
import { Calendar, MapPin, MessageCircle, Sparkles, X } from "lucide-react";
import { HangoutChatContext } from "./HangoutChatDrawer";
import PartnerPhotoBadge from "./PartnerPhotoBadge";
import { audio } from "../utils/audio";

export interface HangoutMessageThreadItem {
  key: string;
  peerName: string;
  peerPhotoUrl?: string;
  activityTitle: string;
  scheduleLabel?: string;
  venue?: string;
  statusLabel: string;
  lastMessage?: string;
  lastSenderName?: string;
  lastTimestampMs: number;
  chatContext: HangoutChatContext;
}

interface HangoutMessagesDrawerProps {
  isOpen: boolean;
  viewerRole: "seeker" | "partner";
  threads: HangoutMessageThreadItem[];
  onSelectThread: (ctx: HangoutChatContext) => void;
  onClose: () => void;
}

export default function HangoutMessagesDrawer({
  isOpen,
  viewerRole,
  threads,
  onSelectThread,
  onClose,
}: HangoutMessagesDrawerProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[60] bg-[#011C92]/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white border border-[#0A2EB8]/20 rounded-t-3xl sm:rounded-3xl max-w-lg w-full shadow-2xl overflow-hidden max-h-[88vh] flex flex-col text-[#0B1230]">
        <div className="bg-[#011C92] text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-full bg-[#3DAAFC]/25 border border-[#3DAAFC]/50 flex items-center justify-center shrink-0">
              <MessageCircle className="w-5 h-5 text-[#FFC83D]" />
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#FFC83D] block">
                Happy Hangouts Chat &amp; Planning
              </span>
              <h3 className="font-display text-lg font-extrabold truncate">
                {viewerRole === "seeker"
                  ? "Messages with Partners"
                  : "Messages with Seekers"}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              audio.playClick();
              onClose();
            }}
            aria-label="Close messages"
            className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3 bg-[#F9FBFF]">
          {threads.length === 0 ? (
            <div className="bg-white border border-[#0A2EB8]/12 rounded-2xl p-8 text-center space-y-2">
              <Sparkles className="w-7 h-7 text-[#0A2EB8] mx-auto" />
              <p className="font-display text-base font-bold text-[#0B1230]">
                No Accepted Chats Yet
              </p>
              <p className="text-xs text-[#475569] leading-relaxed max-w-xs mx-auto">
                {viewerRole === "seeker"
                  ? "As soon as a Hangout Partner accepts your request, 1-on-1 chat unlocks right here so you can plan the meetup together."
                  : "Accept an incoming Hangout request to automatically unlock live 1-on-1 planning chat with your Seeker."}
              </p>
            </div>
          ) : (
            threads.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  audio.playClick();
                  onClose();
                  onSelectThread(item.chatContext);
                }}
                className="w-full text-left bg-white border border-[#0A2EB8]/15 hover:border-[#0A2EB8] rounded-2xl p-4 shadow-xs transition-all flex items-start justify-between gap-3 cursor-pointer"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <PartnerPhotoBadge
                    unlocked={true}
                    photoUrl={viewerRole === "seeker" ? item.peerPhotoUrl : undefined}
                    name={item.peerName}
                    sizeClass="w-12 h-12"
                    roundedClass="rounded-full"
                  />
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-sm sm:text-base font-extrabold text-[#0B1230] truncate">
                        {item.peerName}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-extrabold uppercase">
                        {item.statusLabel}
                      </span>
                    </div>
                    <p className="text-xs font-bold text-[#0A2EB8] truncate">
                      {item.activityTitle}
                    </p>
                    <p className="text-xs text-[#475569] line-clamp-1">
                      {item.lastMessage
                        ? `${item.lastSenderName ? `${item.lastSenderName}: ` : ""}${item.lastMessage}`
                        : "Accepted! Tap to plan spot, time & details together."}
                    </p>
                    {(item.scheduleLabel || item.venue) && (
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#64748B] pt-0.5">
                        {item.scheduleLabel && (
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3 h-3 text-[#0A2EB8]" />
                            <span>{item.scheduleLabel}</span>
                          </span>
                        )}
                        {item.venue && (
                          <span className="inline-flex items-center gap-1 truncate max-w-[200px]">
                            <MapPin className="w-3 h-3 text-[#0A2EB8] shrink-0" />
                            <span className="truncate">{item.venue}</span>
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <span className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#0A2EB8] text-white text-xs font-extrabold inline-flex items-center gap-1 shrink-0 self-center">
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Chat</span>
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
