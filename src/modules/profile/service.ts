import "server-only";

import { z } from "zod";
import type { Session } from "@/server/auth/session";
import { getCloudinary } from "@/server/cloudinary";
import { db } from "@/server/db";
import { ApiError } from "@/server/http";

export type Profile = {
  name: string;
  email: string;
  phone: string;
  jobTitle: string | null;
  branch: string | null;
  role: string;
  company: string;
  avatarUrl: string | null;
  hasEmployeeRecord: boolean;
};

export async function getProfile(session: Session): Promise<Profile> {
  const user = await db.user.findUnique({
    where: { id: session.userId },
    select: { name: true, email: true, avatarUrl: true },
  });

  if (!user) throw new ApiError(404, "User not found");

  const employee = session.employeeId
    ? await db.employee.findFirst({
        where: { id: session.employeeId, companyId: session.companyId },
        select: { phone: true, jobTitle: true, location: { select: { name: true } } },
      })
    : null;

  return {
    name: session.name,
    email: user.email,
    phone: employee?.phone ?? "",
    jobTitle: employee?.jobTitle ?? null,
    branch: employee?.location?.name ?? null,
    role: session.role,
    company: session.company,
    avatarUrl: user.avatarUrl ?? null,
    hasEmployeeRecord: Boolean(employee),
  };
}

export const profileInput = z.object({
  name: z.string().trim().min(2, "Name is too short").max(80, "Name is too long"),
  phone: z
    .string()
    .trim()
    .max(30, "Phone number is too long")
    .regex(/^[+\d\s()-]*$/, "Use digits, spaces, +, - or brackets only")
    .optional()
    .default(""),
});

/** Users edit their own display name and phone. Job, branch and role stay with admins. */
export async function updateProfile(session: Session, input: z.infer<typeof profileInput>) {
  const [firstName, ...rest] = input.name.split(/\s+/);
  const lastName = rest.join(" ");

  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: session.userId }, data: { name: input.name } });

    if (session.employeeId) {
      await tx.employee.updateMany({
        where: { id: session.employeeId, companyId: session.companyId },
        data: { firstName, lastName, phone: input.phone || null },
      });
    }

    await tx.auditLog.create({
      data: {
        companyId: session.companyId,
        userId: session.userId,
        action: "user.profile.update",
        entity: "User",
        entityId: session.userId,
        after: { name: input.name, phone: input.phone || null },
      },
    });
  });

  return getProfile({ ...session, name: input.name });
}

const AVATAR_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;

/** True when the bytes start with a JPEG, PNG, GIF or WebP signature. */
export function looksLikeImage(b: Uint8Array) {
  const at = (offset: number, ...bytes: number[]) => bytes.every((v, i) => b[offset + i] === v);
  return (
    at(0, 0xff, 0xd8, 0xff) || // JPEG
    at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a) || // PNG
    at(0, 0x47, 0x49, 0x46, 0x38) || // GIF8
    (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) // RIFF....WEBP
  );
}

/** Upload a new profile photo to Cloudinary (cropped to a 256px square) and drop the old one. */
export async function uploadAvatar(session: Session, file: File) {
  if (!AVATAR_TYPES.has(file.type)) {
    throw new ApiError(400, "Please choose a JPG, PNG, WebP or GIF image");
  }

  if (file.size > AVATAR_MAX_BYTES) {
    throw new ApiError(400, "The image must be 2 MB or smaller");
  }

  let cloudinary;
  try {
    cloudinary = getCloudinary();
  } catch {
    throw new ApiError(503, "Photo uploads are not set up on this server yet");
  }

  const buffer = Buffer.from(await file.arrayBuffer());

  // The browser's declared type can be faked: check the file's real signature too, so an
  // HTML/SVG/script file renamed to .png is refused before it goes anywhere.
  if (buffer.length > AVATAR_MAX_BYTES || !looksLikeImage(buffer)) {
    throw new ApiError(400, "Please choose a JPG, PNG, WebP or GIF image");
  }

  const result = await new Promise<{ secure_url: string; public_id: string }>((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: `opsora/avatars/${session.companyId}`,
        resource_type: "image",
        overwrite: false,
        transformation: [{ width: 256, height: 256, crop: "fill", gravity: "face" }, { fetch_format: "auto", quality: "auto" }],
      },
      (error, uploaded) => {
        if (error || !uploaded) reject(error ?? new Error("Upload failed"));
        else resolve({ secure_url: uploaded.secure_url, public_id: uploaded.public_id });
      },
    );
    stream.end(buffer);
  }).catch(() => {
    throw new ApiError(502, "The photo could not be uploaded. Please try again.");
  });

  const previous = await db.user.findUnique({ where: { id: session.userId }, select: { avatarPublicId: true } });

  await db.user.update({
    where: { id: session.userId },
    data: { avatarUrl: result.secure_url, avatarPublicId: result.public_id },
  });

  await destroyQuietly(previous?.avatarPublicId);

  return { avatarUrl: result.secure_url };
}

export async function removeAvatar(session: Session) {
  const user = await db.user.findUnique({ where: { id: session.userId }, select: { avatarPublicId: true } });

  await db.user.update({
    where: { id: session.userId },
    data: { avatarUrl: null, avatarPublicId: null },
  });

  await destroyQuietly(user?.avatarPublicId);

  return { avatarUrl: null };
}

/** Deleting the old file is housekeeping: a failure must not fail the user's request. */
async function destroyQuietly(publicId: string | null | undefined) {
  if (!publicId) return;
  try {
    await getCloudinary().uploader.destroy(publicId, { resource_type: "image" });
  } catch (error) {
    console.error("Could not delete old avatar", error);
  }
}
