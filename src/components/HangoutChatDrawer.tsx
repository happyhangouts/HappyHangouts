import React, { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Loader2,
  MapPin,
  MessageCircle,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  X,
} from "lucide-react";
import {
  HangoutChatMessageRecord,
  ensureHangoutChatThread,
  sendHangoutChatMessage,
  subscribeHangoutChatMessages,
} from "../lib/chat";
import PartnerPhotoBadge from "./PartnerPhotoBadge";
import { audio } from "../utils/audio";

export interface HangoutChatPartnerInfo {
  name: string;
  photoUrl?: string;
  city?: string;
  hubs?: string[];
  bio?: string;
  skills?: string[];
  rating?: number;
  reviewCount?: number;
  completedCount?: number;
}

export interface HangoutChatContext {
  threadId: string;
  seekerUid: string;
  partnerUid: string;
  seekerName: string;
  partnerName: string;
  activityTitle: string;
  venue?: string;
  scheduleLabel?: string;
  statusLabel?: string;
  viewerRole: "seeker" | "partner";
  actorName: string;
  partnerInfo?: HangoutChatPartnerInfo;
}

interface HangoutChatDrawerProps {
  chat: HangoutChatContext | null;
  currentUid: string;
  onClose: () => void;
}

const QUICK_STARTERS = [
  "Let's plan our exact meeting gate / reception spot!",
  "Does the scheduled time still work smoothly for you?",
  "Court / venue entry & food bills are separate at the spot.",
  "On my way — see you soon!",
];

export default function HangoutChatDrawer({
  chat,
  currentUid,
  onClose,
}: HangoutChatDrawerProps) {
  const [messages, setMessages] = useState<HangoutChatMessageRecord[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [ready, setReady] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!chat) {
      setMessages([]);
      setReady(false);
      setErrorMsg(null);
      return;
    }

    let active = true;
    let unsubMessages: (() => void) | null = null;
    setMessages([]);
    setReady(false);
    setErrorMsg(null);

    ensureHangoutChatThread({
      threadId: chat.threadId,
      seekerUid: chat.seekerUid,
      partnerUid: chat.partnerUid,
      seekerName: chat.seekerName,
      partnerName: chat.partnerName,
      activityTitle: chat.activityTitle,
    })
      .then(() => {
        if (!active) return;
        setReady(true);
        unsubMessages = subscribeHangoutChatMessages(chat.threadId, (rows) => {
          if (active) setMessages(rows);
        });
      })
      .catch((err: any) => {
        if (active) setErrorMsg(err?.message || "Could not open chat thread.");
      });

    return () => {
      active = false;
      if (unsubMessages) unsubMessages();
    };
  }, [chat]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  if (!chat) return null;

  const isSeeker = chat.viewerRole === "seeker";
  const peerName = isSeeker ? chat.partnerName : chat.seekerName;
  const info = chat.partnerInfo;

  const handleSend = async (textOverride?: string) => {
    const content = (textOverride ?? draft).trim();
    if (!content || sending) return;
    setSending(true);
    setErrorMsg(null);
    audio.playClick();
    try {
      await sendHangoutChatMessage({
        threadId: chat.threadId,
        seekerUid: chat.seekerUid,
        partnerUid: chat.partnerUid,
        seekerName: chat.seekerName,
        partnerName: chat.partnerName,
        activityTitle: chat.activityTitle,
        senderRole: chat.viewerRole,
        senderName: chat.actorName,
        text: content,
      });
      if (!textOverride) setDraft("");
      audio.playSuccess();
    } catch (err: any) {
      setErrorMsg(err?.message || "Could not send message.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] bg-[#011C92]/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white border border-[#0A2EB8]/20 rounded-t-3xl sm:rounded-3xl max-w-xl w-full shadow-2xl overflow-hidden h-[92dvh] sm:h-[85vh] flex flex-col text-[#0B1230]">
        {/* Header */}
        <div className="bg-[#011C92] text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <PartnerPhotoBadge
              unlocked={true}
              photoUrl={isSeeker ? info?.photoUrl : undefined}
              name={peerName}
              sizeClass="w-11 h-11"
              roundedClass="rounded-full"
            />
            <div className="min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#FFC83D] flex items-center gap-1">
                <MessageCircle className="w-3 h-3" />
                <span>{chat.statusLabel || "Accepted · Chat & Plan Hangout"}</span>
              </span>
              <h3 className="font-display text-base sm:text-lg font-extrabold truncate">
                {peerName}
              </h3>
              <p className="text-[11px] text-white/75 truncate">
                {chat.activityTitle}
                {chat.scheduleLabel ? ` · ${chat.scheduleLabel}` : ""}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              audio.playClick();
              onClose();
            }}
            aria-label="Close hangout chat"
            className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Unlocked Partner Identity Card (Shown to Seeker upon acceptance) */}
        {isSeeker && (
          <div className="bg-[#F3F7FF] border-b border-[#0A2EB8]/12 px-5 py-3.5 space-y-2 shrink-0">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-extrabold text-[#0B1230] inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#19C37D]" />
                    <span>Partner Unlocked</span>
                  </span>
                  {typeof info?.rating === "number" && (
                    <span className="inline-flex items-center gap-1 font-bold text-[#0A2EB8]">
                      <Star className="w-3.5 h-3.5 fill-[#FFC83D] text-[#FFC83D]" />
                      <span>{info.rating.toFixed(1)}</span>
                      {typeof info.reviewCount === "number" && (
                        <span className="text-[#475569] font-normal">
                          ({info.reviewCount} reviews)
                        </span>
                      )}
                    </span>
                  )}
                  {typeof info?.completedCount === "number" && info.completedCount > 0 && (
                    <span className="text-[#475569]">· {info.completedCount} hangouts hosted</span>
                  )}
                </div>

                {info?.bio && (
                  <p className="text-xs text-[#475569] leading-relaxed line-clamp-2">
                    {info.bio}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#0B1230]/80">
                  {(chat.venue || (info?.hubs && info.hubs.length > 0)) && (
                    <span className="inline-flex items-center gap-1 font-medium">
                      <MapPin className="w-3 h-3 text-[#0A2EB8]" />
                      <span>
                        {chat.venue || info?.hubs?.slice(0, 2).join(", ")}
                      </span>
                    </span>
                  )}
                  {info?.skills && info.skills.length > 0 && (
                    <span className="text-[#0A2EB8] font-semibold">
                      · {info.skills.slice(0, 3).join(", ")}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Messages Thread */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-3 bg-[#F9FBFF]">
          <div className="p-3 rounded-2xl bg-white border border-[#0A2EB8]/12 text-[11px] text-[#475569] flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-[#19C37D] shrink-0 mt-0.5" />
            <span>
              Coordinate your exact public meetup gate cleanly here. Always swap your 6-digit{" "}
              <strong className="text-[#0B1230]">Happy Key</strong> when you meet in person to activate Blue Light.
            </span>
          </div>

          {!ready && messages.length === 0 && !errorMsg && (
            <div className="py-10 flex items-center justify-center gap-2 text-xs text-[#475569]">
              <Loader2 className="w-4 h-4 animate-spin text-[#0A2EB8]" />
              <span>Opening encrypted hangout chat...</span>
            </div>
          )}

          {ready && messages.length === 0 && (
            <div className="py-6 text-center space-y-3">
              <Sparkles className="w-6 h-6 text-[#0A2EB8] mx-auto" />
              <p className="text-xs font-semibold text-[#475569]">
                Your hangout is accepted — say hi to {peerName.split(" ")[0]}!
              </p>
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                {QUICK_STARTERS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    disabled={sending}
                    onClick={() => void handleSend(q)}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white border border-[#0A2EB8]/20 hover:border-[#0A2EB8] text-xs font-semibold text-[#0B1230] cursor-pointer text-left"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg) => {
            const mine = msg.senderUid === currentUid;
            const timeLabel = msg.createdAt?.toDate
              ? msg.createdAt
                  .toDate()
                  .toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
              : "Sending";
            return (
              <div
                key={msg.messageId}
                className={`flex flex-col ${mine ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed shadow-xs ${
                    mine
                      ? "bg-[#0A2EB8] text-white rounded-br-sm"
                      : "bg-white border border-[#0B1230]/12 text-[#0B1230] rounded-bl-sm"
                  }`}
                >
                  <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                </div>
                <span className="text-[10px] text-[#475569] mt-1 px-1">
                  {mine ? "You" : msg.senderName} · {timeLabel}
                </span>
              </div>
            );
          })}
          <div ref={endRef} />
        </div>

        {errorMsg && (
          <div className="mx-4 mb-2 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800">
            {errorMsg}
          </div>
        )}

        {/* Sticky Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSend();
          }}
          className="p-3 sm:p-4 bg-white border-t border-[#0B1230]/10 flex items-center gap-2 shrink-0"
        >
          <input
            type="text"
            value={draft}
            maxLength={500}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={`Message ${peerName.split(" ")[0]}...`}
            className="flex-1 min-h-[44px] text-sm"
          />
          <button
            type="submit"
            disabled={sending || draft.trim().length === 0}
            className="min-h-[44px] min-w-[44px] px-4 rounded-xl bg-[#FFC83D] hover:bg-[#f5bc2c] disabled:opacity-50 text-[#0B1230] font-extrabold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
          >
            {sending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <>
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline">Send</span>
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
