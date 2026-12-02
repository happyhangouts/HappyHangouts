import {
  Timestamp,
  collection,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  where,
} from "firebase/firestore";
import {
  FIELD_LIMITS,
  OperationType,
  auth,
  clampString,
  db,
  handleFirestoreError,
  normalizeDocId,
} from "./firebase";

export interface HangoutChatThreadRecord {
  threadId: string;
  seekerUid: string;
  partnerUid: string;
  seekerName: string;
  partnerName: string;
  activityTitle: string;
  lastMessage?: string;
  lastSenderName?: string;
  lastMessageAtMs?: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface HangoutChatMessageRecord {
  messageId: string;
  threadId: string;
  senderUid: string;
  senderName: string;
  senderRole: "seeker" | "partner";
  text: string;
  createdAt?: Timestamp;
}

export function getCanonicalChatThreadId(input: {
  requestId?: string | null;
  bookingId?: string | null;
}): string {
  const raw = input.requestId || input.bookingId || "";
  return normalizeDocId(raw);
}

export function subscribeHangoutChatThread(
  threadId: string,
  onData: (thread: HangoutChatThreadRecord | null) => void
) {
  const cleanId = normalizeDocId(threadId);
  return onSnapshot(
    doc(db, "hangout_chats", cleanId),
    (snap) => {
      onData(snap.exists() ? (snap.data() as HangoutChatThreadRecord) : null);
    },
    (err) => handleFirestoreError(err, OperationType.GET, `hangout_chats/${cleanId}`)
  );
}

export function subscribeMyHangoutChats(
  uid: string,
  role: "seeker" | "partner",
  onData: (threads: HangoutChatThreadRecord[]) => void
) {
  const cleanUid = normalizeDocId(uid);
  const field = role === "seeker" ? "seekerUid" : "partnerUid";
  const q = query(collection(db, "hangout_chats"), where(field, "==", cleanUid));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => d.data() as HangoutChatThreadRecord)
        .sort((a, b) => {
          const ta =
            a.lastMessageAtMs ||
            a.updatedAt?.toMillis?.() ||
            a.createdAt?.toMillis?.() ||
            0;
          const tb =
            b.lastMessageAtMs ||
            b.updatedAt?.toMillis?.() ||
            b.createdAt?.toMillis?.() ||
            0;
          return tb - ta;
        });
      onData(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, "hangout_chats")
  );
}

export function subscribeHangoutChatMessages(
  threadId: string,
  onData: (messages: HangoutChatMessageRecord[]) => void
) {
  const cleanId = normalizeDocId(threadId);
  const q = query(
    collection(db, "hangout_chats", cleanId, "messages"),
    orderBy("createdAt", "asc")
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data() as HangoutChatMessageRecord);
      onData(items);
    },
    (err) =>
      handleFirestoreError(err, OperationType.LIST, `hangout_chats/${cleanId}/messages`)
  );
}

export async function ensureHangoutChatThread(input: {
  threadId: string;
  seekerUid: string;
  partnerUid: string;
  seekerName: string;
  partnerName: string;
  activityTitle: string;
}): Promise<HangoutChatThreadRecord> {
  const caller = auth.currentUser;
  if (!caller) throw new Error("Sign in to open hangout chat.");

  const cleanThreadId = normalizeDocId(input.threadId);
  const threadRef = doc(db, "hangout_chats", cleanThreadId);
  const existing = await getDoc(threadRef);
  if (existing.exists()) {
    return existing.data() as HangoutChatThreadRecord;
  }

  const safeSeekerName = clampString(input.seekerName || "Hangout Seeker", FIELD_LIMITS.NAME_MAX);
  const safePartnerName = clampString(input.partnerName || "Verified Partner", FIELD_LIMITS.NAME_MAX);
  const safeActivity = clampString(
    (input.activityTitle || "Happy Hangout").length >= 2
      ? input.activityTitle
      : "Happy Hangout",
    FIELD_LIMITS.EXPERIENCE_MAX
  );

  const payload = {
    threadId: cleanThreadId,
    seekerUid: normalizeDocId(input.seekerUid),
    partnerUid: normalizeDocId(input.partnerUid),
    seekerName: safeSeekerName.length >= 2 ? safeSeekerName : "Hangout Seeker",
    partnerName: safePartnerName.length >= 2 ? safePartnerName : "Verified Partner",
    activityTitle: safeActivity,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(threadRef);
      if (!snap.exists()) {
        tx.set(threadRef, payload);
      }
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `hangout_chats/${cleanThreadId}`);
  }

  const refreshed = await getDoc(threadRef);
  return (refreshed.exists() ? refreshed.data() : payload) as HangoutChatThreadRecord;
}

export async function sendHangoutChatMessage(input: {
  threadId: string;
  seekerUid: string;
  partnerUid: string;
  seekerName: string;
  partnerName: string;
  activityTitle: string;
  senderRole: "seeker" | "partner";
  senderName: string;
  text: string;
}): Promise<void> {
  const caller = auth.currentUser;
  if (!caller) throw new Error("Sign in to send messages.");

  const trimmed = clampString(input.text.trim(), 500);
  if (trimmed.length < 1) {
    throw new Error("Please write a message before sending.");
  }

  const cleanThreadId = normalizeDocId(input.threadId);
  const threadRef = doc(db, "hangout_chats", cleanThreadId);
  const messageId = normalizeDocId(
    `msg_${Date.now()}_${Math.floor(100 + Math.random() * 899)}`
  );
  const msgRef = doc(db, "hangout_chats", cleanThreadId, "messages", messageId);

  const safeSeekerName = clampString(input.seekerName || "Hangout Seeker", FIELD_LIMITS.NAME_MAX);
  const safePartnerName = clampString(input.partnerName || "Verified Partner", FIELD_LIMITS.NAME_MAX);
  const safeSenderName = clampString(input.senderName || "Member", FIELD_LIMITS.NAME_MAX);
  const safeActivity = clampString(
    (input.activityTitle || "Happy Hangout").length >= 2
      ? input.activityTitle
      : "Happy Hangout",
    FIELD_LIMITS.EXPERIENCE_MAX
  );

  try {
    await runTransaction(db, async (tx) => {
      const threadSnap = await tx.get(threadRef);
      if (!threadSnap.exists()) {
        tx.set(threadRef, {
          threadId: cleanThreadId,
          seekerUid: normalizeDocId(input.seekerUid),
          partnerUid: normalizeDocId(input.partnerUid),
          seekerName: safeSeekerName.length >= 2 ? safeSeekerName : "Hangout Seeker",
          partnerName: safePartnerName.length >= 2 ? safePartnerName : "Verified Partner",
          activityTitle: safeActivity,
          lastMessage: clampString(trimmed, 160),
          lastSenderName: safeSenderName.length >= 2 ? safeSenderName : "Member",
          lastMessageAtMs: Date.now(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(threadRef, {
          lastMessage: clampString(trimmed, 160),
          lastSenderName: safeSenderName.length >= 2 ? safeSenderName : "Member",
          lastMessageAtMs: Date.now(),
          updatedAt: serverTimestamp(),
        });
      }

      tx.set(msgRef, {
        messageId,
        threadId: cleanThreadId,
        senderUid: normalizeDocId(caller.uid),
        senderName: safeSenderName.length >= 2 ? safeSenderName : "Member",
        senderRole: input.senderRole,
        text: trimmed,
        createdAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.WRITE,
      `hangout_chats/${cleanThreadId}/messages/${messageId}`
    );
  }
}
