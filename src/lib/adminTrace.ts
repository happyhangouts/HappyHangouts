import { collection, onSnapshot, orderBy, query } from "firebase/firestore";
import { OperationType, db, handleFirestoreError } from "./firebase";
import { GuardianDispatchRecord } from "./hangoutSessions";
import { HangoutChatThreadRecord } from "./chat";
import { HangoutFeedbackRecord } from "./marketplace";
import { PartnerAvailabilitySlotRecord } from "./partners";
import { NotificationRecord } from "./notifications";

export function subscribeAllGuardianDispatchesForAdmin(
  onData: (rows: GuardianDispatchRecord[]) => void
) {
  return onSnapshot(
    query(collection(db, "guardian_dispatches"), orderBy("createdAt", "desc")),
    (snap) => {
      onData(snap.docs.map((d) => d.data() as GuardianDispatchRecord));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, "guardian_dispatches")
  );
}

export function subscribeAllHangoutChatsForAdmin(
  onData: (rows: HangoutChatThreadRecord[]) => void
) {
  return onSnapshot(
    collection(db, "hangout_chats"),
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

export function subscribeAllFeedbackForAdmin(
  onData: (rows: HangoutFeedbackRecord[]) => void
) {
  return onSnapshot(
    query(collection(db, "hangout_feedback"), orderBy("createdAt", "desc")),
    (snap) => {
      onData(snap.docs.map((d) => d.data() as HangoutFeedbackRecord));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, "hangout_feedback")
  );
}

export function subscribeAllAvailabilitySlotsForAdmin(
  onData: (rows: PartnerAvailabilitySlotRecord[]) => void
) {
  return onSnapshot(
    collection(db, "partner_availability"),
    (snap) => {
      const items = snap.docs
        .map((d) => d.data() as PartnerAvailabilitySlotRecord)
        .sort((a, b) => {
          const dCmp = b.date.localeCompare(a.date);
          return dCmp !== 0 ? dCmp : b.startTime.localeCompare(a.startTime);
        });
      onData(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, "partner_availability")
  );
}

export function subscribeAllNotificationsForAdmin(
  onData: (rows: NotificationRecord[]) => void
) {
  return onSnapshot(
    query(collection(db, "notifications"), orderBy("createdAt", "desc")),
    (snap) => {
      onData(snap.docs.map((d) => d.data() as NotificationRecord));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, "notifications")
  );
}
