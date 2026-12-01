import {
  Timestamp,
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import {
  FIELD_LIMITS,
  OperationType,
  clampString,
  db,
  handleFirestoreError,
  normalizeDocId,
} from "./firebase";

export type NotificationType =
  | "BOOKING_REQUEST"
  | "PARTNER_PROPOSAL"
  | "PAYMENT_REQUIRED"
  | "BOOKING_CONFIRMED"
  | "PARTNER_APPROVED"
  | "REFUND_UPDATE"
  | "ADMIN_BROADCAST"
  | "MEETING_VERIFIED"
  | "BLUE_LIGHT_STARTED"
  | "END_REQUESTED"
  | "HANGOUT_COMPLETED"
  | "SOS_ALERT"
  | "DISPUTE_ALERT";

export interface NotificationRecord {
  notificationId: string;
  recipientUid: string;
  recipientRole: "seeker" | "partner" | "admin";
  type: NotificationType;
  title: string;
  body: string;
  relatedBookingId?: string;
  isRead: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export function buildNotificationDoc(input: {
  recipientUid: string;
  recipientRole: "seeker" | "partner" | "admin";
  type: NotificationType;
  title: string;
  body: string;
  relatedBookingId?: string;
}) {
  const notificationId = normalizeDocId(
    `ntf_${Date.now()}_${Math.floor(100 + Math.random() * 899)}`
  );
  const payload: Record<string, unknown> = {
    notificationId,
    recipientUid: normalizeDocId(input.recipientUid),
    recipientRole: input.recipientRole,
    type: input.type,
    title: clampString(input.title, FIELD_LIMITS.NOTIF_TITLE_MAX),
    body: clampString(input.body, FIELD_LIMITS.NOTIF_BODY_MAX),
    isRead: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.relatedBookingId) {
    payload.relatedBookingId = normalizeDocId(input.relatedBookingId);
  }
  return { notificationId, payload };
}

export function subscribeMyNotifications(
  uid: string,
  onData: (items: NotificationRecord[]) => void
) {
  const q = query(
    collection(db, "notifications"),
    where("recipientUid", "==", uid)
  );
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => d.data() as NotificationRecord)
        .sort((a, b) => {
          const ta = a.createdAt?.toMillis?.() || 0;
          const tb = b.createdAt?.toMillis?.() || 0;
          return tb - ta;
        });
      onData(rows);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, "notifications")
  );
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  const path = `notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, "notifications", notificationId), {
      isRead: true,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function markAllNotificationsRead(
  items: NotificationRecord[]
): Promise<void> {
  const unread = items.filter((n) => !n.isRead);
  await Promise.all(unread.map((n) => markNotificationRead(n.notificationId)));
}
