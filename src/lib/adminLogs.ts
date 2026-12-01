import {
  Timestamp,
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";
import {
  OperationType,
  auth,
  clampString,
  db,
  handleFirestoreError,
  normalizeDocId,
} from "./firebase";

export interface AdminLogRecord {
  logId: string;
  adminUid: string;
  adminEmail: string;
  action: string;
  targetCollection: string;
  targetId: string;
  details?: string;
  createdAt?: Timestamp;
}

export async function logAdminAction(input: {
  action: string;
  targetCollection: string;
  targetId: string;
  details?: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) return;

  const logId = normalizeDocId(
    `log_${Date.now()}_${Math.floor(100 + Math.random() * 899)}`
  );
  const payload: Record<string, unknown> = {
    logId,
    adminUid: normalizeDocId(user.uid),
    adminEmail: clampString(user.email, 120),
    action: clampString(input.action, 80),
    targetCollection: clampString(input.targetCollection, 60),
    targetId: clampString(input.targetId, 128),
    createdAt: serverTimestamp(),
  };

  if (input.details?.trim()) {
    payload.details = clampString(input.details, 500);
  }

  try {
    await setDoc(doc(db, "admin_logs", logId), payload);
  } catch (err) {
    console.error("Failed to record admin log:", err);
  }
}

export function subscribeAdminLogs(onData: (rows: AdminLogRecord[]) => void) {
  const q = query(collection(db, "admin_logs"), orderBy("createdAt", "desc"));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as AdminLogRecord));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, "admin_logs")
  );
}
