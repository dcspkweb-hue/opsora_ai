import { getCloudinary } from "@/server/cloudinary";
import { db } from "@/server/db";
import { ApiError, route } from "@/server/http";

export const PATCH = route<{ id: string; docId: string }>(
  async ({ req, session, params }) => {
    const canManage =
      session.role === "OWNER" ||
      session.role === "ADMIN" ||
      session.role === "MANAGER";

    if (!canManage && session.employeeId !== params.id) {
      throw new ApiError(403, "You can only upload your own documents.");
    }

    const doc = await db.employeeDocument.findFirst({
      where: {
        id: params.docId,
        employeeId: params.id,
        companyId: session.companyId,
      },
      select: { id: true },
    });

    if (!doc) {
      throw new ApiError(404, "Document request not found.");
    }

    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) {
      throw new ApiError(400, "Please select a valid file to upload.");
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const cloudinary = getCloudinary();

    const resourceType = file.type.startsWith("image/") ? "image" : "raw";

    const uploadResult = await new Promise<{ secure_url: string }>(
      (resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          {
            folder: `opsora/documents/${session.companyId}/${params.id}`,
            resource_type: resourceType,
            access_mode: "public",
            public_id: `${params.docId}-${Date.now()}`,
          },
          (error, result) => {
            if (error || !result?.secure_url) {
              reject(error ?? new Error("Cloudinary upload failed"));
              return;
            }
            resolve({ secure_url: result.secure_url });
          },
        );
        stream.end(buffer);
      },
    );

    return db.employeeDocument.update({
      where: { id: doc.id },
      data: { fileUrl: uploadResult.secure_url },
    });
  },
);

export const DELETE = route<{ id: string; docId: string }>(
  async ({ session, params }) => {
    if (session.role !== "OWNER") {
      throw new ApiError(403, "Only the company owner can delete documents.");
    }

    const doc = await db.employeeDocument.findFirst({
      where: {
        id: params.docId,
        employeeId: params.id,
        companyId: session.companyId,
      },
      select: { id: true },
    });

    if (!doc) {
      throw new ApiError(404, "Document not found.");
    }

    await db.employeeDocument.delete({ where: { id: doc.id } });
    return { deleted: true, id: doc.id };
  },
);
