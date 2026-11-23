import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { auth, normalizeDocId, storage } from "./firebase";

const MAX_KYC_BYTES = 5 * 1024 * 1024;
const MAX_AVATAR_BYTES = 3 * 1024 * 1024;

const ALLOWED_KYC_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
]);

const ALLOWED_AVATAR_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

function sanitizeExtension(fileName: string, mimeType: string): string {
  if (mimeType === "application/pdf") return "pdf";
  if (mimeType === "image/png") return "png";
  if (mimeType === "image/webp") return "webp";
  const rawExt = fileName.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
  return ["jpg", "jpeg", "png", "webp", "pdf"].includes(rawExt) ? rawExt : "jpg";
}

export interface UploadedStorageFile {
  storagePath: string;
  downloadUrl?: string;
}

/**
 * Uploads an identity verification document to /kyc_docs/{uid}/{fileName}.
 * Strictly isolated by storage.rules to the owning verified user and Admins.
 */
export async function uploadKycDocument(file: File, docLabel = "id_doc"): Promise<UploadedStorageFile> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error("Please sign in with a verified email before uploading verification documents.");
  }
  if (!ALLOWED_KYC_TYPES.has(file.type)) {
    throw new Error("Verification document must be a JPG, PNG, WebP image, or PDF file.");
  }
  if (file.size > MAX_KYC_BYTES) {
    throw new Error("Verification document must be 5 MB or smaller.");
  }

  const ext = sanitizeExtension(file.name, file.type);
  const safeLabel = normalizeDocId(docLabel);
  const storagePath = `kyc_docs/${user.uid}/${safeLabel}_${Date.now()}.${ext}`;
  const fileRef = ref(storage, storagePath);

  await uploadBytes(fileRef, file, {
    contentType: file.type,
    customMetadata: {
      uploadedBy: user.uid,
      purpose: "kyc_verification",
    },
  });

  return { storagePath };
}

/**
 * Uploads a profile photo to /avatars/{uid}/{fileName} and returns the download URL.
 */
export async function uploadProfileAvatar(file: File): Promise<UploadedStorageFile> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error("Please sign in with a verified email before uploading a profile photo.");
  }
  if (!ALLOWED_AVATAR_TYPES.has(file.type)) {
    throw new Error("Profile photo must be a JPG, PNG, or WebP image.");
  }
  if (file.size > MAX_AVATAR_BYTES) {
    throw new Error("Profile photo must be 3 MB or smaller.");
  }

  const ext = sanitizeExtension(file.name, file.type);
  const storagePath = `avatars/${user.uid}/avatar_${Date.now()}.${ext}`;
  const fileRef = ref(storage, storagePath);

  await uploadBytes(fileRef, file, {
    contentType: file.type,
    customMetadata: {
      uploadedBy: user.uid,
      purpose: "profile_avatar",
    },
  });

  const downloadUrl = await getDownloadURL(fileRef);
  return { storagePath, downloadUrl };
}
