"use client";

import { useState, type FormEvent } from "react";
import { useServerState } from "@/lib/use-server-state";
import {
    Upload,
    Film,
    FileText,
    Download,
    Trash2,
    Paperclip,
} from "lucide-react";
import { GlassCard } from "@/components/ui/GlassCard";
import { useConfirm } from "@/components/ui/kit";

type Material = {
    id: string;
    courseId: string;
    lessonId: string | null;
    type: "VIDEO" | "DOCUMENT";
    title: string;
    originalFilename: string | null;
    format: string | null;
    fileSize: number | null;
    durationSeconds: number | null;
};

type Lesson = {
    id: string;
    title: string;
    order: number;
};

type Props = {
    courseId: string;
    initialMaterials: Material[];
    lessons: Lesson[];
    courseStatus: "DRAFT" | "PUBLISHED" | "ARCHIVED";
};

type UploadSignature = {
    apiKey: string;
    timestamp: number;
    signature: string;
    folder: string;
    publicId: string;
    resourceType: "video" | "raw";
    deliveryType: "authenticated";
    allowedFormats: string[];
    uploadUrl: string;
};

function formatBytes(bytes: number | null) {
    if (!bytes) return "Size unavailable";

    if (bytes < 1024 * 1024) {
        return `${(bytes / 1024).toFixed(1)} KB`;
    }

    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function uploadToCloudinary(
    uploadUrl: string,
    formData: FormData,
    onProgress: (percentage: number) => void,
): Promise<{ public_id: string }> {
    return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();

        xhr.open("POST", uploadUrl);

        xhr.upload.onprogress = (event) => {
            if (event.lengthComputable) {
                onProgress(
                    Math.round((event.loaded / event.total) * 100),
                );
            }
        };

        xhr.onload = () => {
            let result: Record<string, unknown>;

            try {
                result = JSON.parse(xhr.responseText);
            } catch {
                reject(new Error("Invalid response from Cloudinary."));
                return;
            }

            if (xhr.status < 200 || xhr.status >= 300) {
                const error = result.error as
                    | { message?: string }
                    | undefined;

                reject(
                    new Error(error?.message || "Cloudinary upload failed."),
                );
                return;
            }

            if (typeof result.public_id !== "string") {
                reject(new Error("Cloudinary did not return an asset ID."));
                return;
            }

            resolve({ public_id: result.public_id });
        };

        xhr.onerror = () => {
            reject(new Error("Network error while uploading to Cloudinary."));
        };

        xhr.onabort = () => {
            reject(new Error("Upload was cancelled."));
        };

        xhr.send(formData);
    });
}

export function CourseMaterialManager({
    courseId,
    initialMaterials,
    lessons,
    courseStatus,
}: Props) {
    const askConfirm = useConfirm();
    const [materials, setMaterials] = useServerState(initialMaterials);
    const [type, setType] = useState<"VIDEO" | "DOCUMENT">("VIDEO");
    const [title, setTitle] = useState("");
    const [lessonId, setLessonId] = useState("");
    const [file, setFile] = useState<File | null>(null);
    const [progress, setProgress] = useState(0);
    const [isUploading, setIsUploading] = useState(false);
    const [deletingId, setDeletingId] = useState<string | null>(null);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    const isDraft = courseStatus === "DRAFT";

    async function submitUpload(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        setError("");
        setSuccess("");

        if (!file) {
            setError("Please select a file to upload.");
            return;
        }

        if (title.trim().length < 2 || title.trim().length > 160) {
            setError("Material title must contain 2–160 characters.");
            return;
        }

        setIsUploading(true);
        setProgress(0);

        try {
            // Step 1: Request a server-generated Cloudinary signature.
            const signatureResponse = await fetch(
                `/api/v1/courses/${encodeURIComponent(courseId)}/materials/sign`,
                {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ type }),
                },
            );

            const signatureResult = await signatureResponse.json();

            if (!signatureResponse.ok) {
                throw new Error(
                    signatureResult.error ||
                    signatureResult.message ||
                    "Unable to prepare upload.",
                );
            }

            const signature = signatureResult as UploadSignature;

            // Step 2: Upload directly to Cloudinary.
            const formData = new FormData();

            formData.append("file", file);
            formData.append("api_key", signature.apiKey);
            formData.append("timestamp", String(signature.timestamp));
            formData.append("signature", signature.signature);
            formData.append("folder", signature.folder);
            formData.append("public_id", signature.publicId);
            formData.append("type", signature.deliveryType);
            formData.append("overwrite", "false");
            formData.append(
                "allowed_formats",
                signature.allowedFormats.join(","),
            );

            const uploaded = await uploadToCloudinary(
                signature.uploadUrl,
                formData,
                setProgress,
            );

            // Step 3: Ask our server to verify and register the asset.
            const registrationResponse = await fetch(
                `/api/v1/courses/${encodeURIComponent(courseId)}/materials`,
                {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        type,
                        title: title.trim(),
                        publicId: uploaded.public_id,
                        originalFilename: file.name,
                        ...(lessonId ? { lessonId } : {}),
                    }),
                },
            );

            const registrationResult = await registrationResponse.json();

            if (!registrationResponse.ok) {
                throw new Error(
                    registrationResult.error ||
                    registrationResult.message ||
                    "Upload succeeded, but material registration failed. Please contact an administrator.",
                );
            }

            setMaterials((current) => [
                ...current,
                registrationResult as Material,
            ]);

            setTitle("");
            setFile(null);
            setLessonId("");
            setProgress(100);
            setSuccess("Material uploaded and saved successfully.");
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to upload material.",
            );
        } finally {
            setIsUploading(false);
        }
    }

    async function deleteMaterial(materialId: string) {
        if (!(await askConfirm({ title: "Delete material?", message: "Delete this course material permanently?", confirmLabel: "Delete" }))) {
            return;
        }

        setError("");
        setSuccess("");
        setDeletingId(materialId);

        try {
            const response = await fetch(
                `/api/v1/courses/${encodeURIComponent(courseId)}/materials/${encodeURIComponent(materialId)}`,
                { method: "DELETE" },
            );

            const result = await response.json();

            if (!response.ok) {
                throw new Error(
                    result.error ||
                    result.message ||
                    "Unable to delete material.",
                );
            }

            setMaterials((current) =>
                current.filter((item) => item.id !== materialId),
            );

            setSuccess("Material deleted successfully.");
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to delete material.",
            );
        } finally {
            setDeletingId(null);
        }
    }

    function renderMaterial(material: Material) {
        return (
            <div
                key={material.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.025] p-3"
            >
                <div className="flex min-w-0 items-center gap-3">
                    {material.type === "VIDEO" ? (
                        <Film size={19} className="shrink-0 text-gold-700" />
                    ) : (
                        <FileText size={19} className="shrink-0 text-gold-700" />
                    )}

                    <div className="min-w-0">
                        <p className="truncate text-sm font-medium">
                            {material.title}
                        </p>

                        <p className="mt-1 text-xs text-white/65">
                            {material.format?.toUpperCase() || material.type}
                            {" · "}
                            {formatBytes(material.fileSize)}
                            {material.durationSeconds
                                ? ` · ${Math.round(material.durationSeconds / 60)} min`
                                : ""}
                        </p>

                        {material.originalFilename && (
                            <p className="mt-1 truncate text-xs text-white/60">
                                {material.originalFilename}
                            </p>
                        )}
                    </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                    <a
                        href={`/api/v1/courses/${encodeURIComponent(courseId)}/materials/${encodeURIComponent(material.id)}/download`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-2 text-xs text-white/80 transition hover:border-gold-400/40 hover:text-gold-700"
                    >
                        <Download size={14} />
                        Download
                    </a>

                    {isDraft && (
                        <button
                            type="button"
                            disabled={deletingId === material.id || isUploading}
                            onClick={() => deleteMaterial(material.id)}
                            className="rounded-lg border border-red-400/20 p-2 text-red-300 transition hover:bg-red-400/10 disabled:opacity-40"
                            title="Delete material"
                        >
                            <Trash2 size={15} />
                        </button>
                    )}
                </div>
            </div>
        );
    }

    return (
        <GlassCard
            title="Course materials"
            icon={<Paperclip size={15} />}
        >
            {!isDraft && (
                <p className="mb-4 rounded-xl border border-gold-400/20 bg-gold-400/10 p-3 text-sm text-gold-700">
                    Only draft courses can be modified. Change the course status
                    to DRAFT before uploading or deleting materials.
                </p>
            )}

            {isDraft && (
                <form onSubmit={submitUpload} className="mb-6 space-y-4">
                    <h3 className="font-medium">Upload a material</h3>

                    <div className="grid gap-4 sm:grid-cols-2">
                        <label className="space-y-2">
                            <span className="text-sm text-white/80">
                                Material type
                            </span>

                            <select
                                value={type}
                                disabled={isUploading}
                                onChange={(event) =>
                                    setType(event.target.value as "VIDEO" | "DOCUMENT")
                                }
                                className="w-full rounded-xl border border-navy-700/25 bg-silk px-3 py-2.5 text-sm text-white outline-none focus:border-gold-500"
                            >
                                <option value="VIDEO">Video</option>
                                <option value="DOCUMENT">Document</option>
                            </select>
                        </label>

                        <label className="space-y-2">
                            <span className="text-sm text-white/80">
                                Attach to
                            </span>

                            <select
                                value={lessonId}
                                disabled={isUploading}
                                onChange={(event) => setLessonId(event.target.value)}
                                className="w-full rounded-xl border border-navy-700/25 bg-silk px-3 py-2.5 text-sm text-white outline-none focus:border-gold-500"
                            >
                                <option value="">Entire course</option>
                                {lessons.map((lesson) => (
                                    <option key={lesson.id} value={lesson.id}>
                                        Lesson {lesson.order}: {lesson.title}
                                    </option>
                                ))}
                            </select>
                        </label>
                    </div>

                    <label className="block space-y-2">
                        <span className="text-sm text-white/80">
                            Material title
                        </span>

                        <input
                            required
                            minLength={2}
                            maxLength={160}
                            value={title}
                            disabled={isUploading}
                            onChange={(event) => setTitle(event.target.value)}
                            placeholder="Introduction video"
                            className="w-full rounded-xl border border-navy-700/25 bg-silk px-3 py-2.5 text-sm text-white outline-none focus:border-gold-500"
                        />
                    </label>

                    <label className="block space-y-2">
                        <span className="text-sm text-white/80">
                            Select file
                        </span>

                        <input
                            type="file"
                            id="academy-material-file"
                            required
                            disabled={isUploading}
                            accept={
                                type === "VIDEO"
                                    ? ".mp4,.mov,.webm,.m4v"
                                    : ".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt"
                            }
                            onChange={(event) => {
                                const selectedFile = event.currentTarget.files?.[0] ?? null;
                                setFile(selectedFile);
                                setError("");
                                setSuccess("");
                            }}
                            className="block w-full rounded-xl border border-white/10 bg-white/5 px-3 py-3 text-sm text-white/80 file:mr-3 file:rounded-lg file:border-0 file:bg-gold-400 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-black"
                        />

                        {file ? (
                            <div className="mt-2 flex items-center justify-between gap-3 rounded-lg border border-gold-400/20 bg-gold-400/5 p-3">
                                <div className="min-w-0">
                                    <p className="truncate text-sm text-white">
                                        {file.name}
                                    </p>
                                    <p className="text-xs text-white/65">
                                        {(file.size / 1024 / 1024).toFixed(2)} MB
                                    </p>
                                </div>

                                <button
                                    type="button"
                                    disabled={isUploading}
                                    onClick={() => {
                                        setFile(null);
                                        const input = document.getElementById(
                                            "academy-material-file",
                                        ) as HTMLInputElement | null;
                                        if (input) input.value = "";
                                    }}
                                    className="shrink-0 text-xs text-red-300 hover:text-red-200"
                                >
                                    Remove
                                </button>
                            </div>
                        ) : (
                            <p className="text-xs text-white/60">
                                No file selected.
                            </p>
                        )}

                        <p className="text-xs text-white/60">
                            {type === "VIDEO"
                                ? "Supported: MP4, MOV, WebM, M4V"
                                : "Supported: PDF, DOC, DOCX, PPT, PPTX, XLS, XLSX, TXT"}
                        </p>

                        <p className="text-xs text-white/60">
                            {type === "VIDEO"
                                ? "Supported: MP4, MOV, WebM, M4V"
                                : "Supported: PDF, DOC, DOCX, PPT, PPTX, XLS, XLSX, TXT"}
                        </p>
                    </label>

                    {isUploading && (
                        <div className="space-y-2">
                            <div className="flex justify-between text-xs text-white/70">
                                <span>Uploading to Cloudinary...</span>
                                <span>{progress}%</span>
                            </div>

                            <div className="h-2 overflow-hidden rounded-full bg-white/10">
                                <div
                                    className="h-full rounded-full bg-gold-400 transition-all"
                                    style={{ width: `${progress}%` }}
                                />
                            </div>
                        </div>
                    )}

                    <button
                        type="submit"
                        disabled={isUploading || !file}
                        className="inline-flex items-center gap-2 rounded-xl bg-gold-400 px-4 py-2.5 text-sm font-semibold text-black transition hover:bg-gold-300 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        <Upload size={15} />
                        {isUploading ? "Uploading..." : "Upload material"}
                    </button>
                </form>
            )}

            {error && (
                <p role="alert" className="mb-3 text-sm text-red-300">
                    {error}
                </p>
            )}

            {success && (
                <p className="mb-4 text-sm text-green-300">
                    {success}
                </p>
            )}

            <div className="space-y-5">
                <div>
                    <h3 className="mb-3 text-sm font-medium text-white/90">
                        Course-level materials
                    </h3>

                    <div className="space-y-2">
                        {materials.filter((item) => !item.lessonId).length === 0 ? (
                            <p className="text-sm text-white/60">
                                No course-level materials uploaded.
                            </p>
                        ) : (
                            materials
                                .filter((item) => !item.lessonId)
                                .map(renderMaterial)
                        )}
                    </div>
                </div>

                {lessons.map((lesson) => {
                    const lessonMaterials = materials.filter(
                        (item) => item.lessonId === lesson.id,
                    );

                    return (
                        <div key={lesson.id}>
                            <h3 className="mb-3 text-sm font-medium text-white/90">
                                Lesson {lesson.order}: {lesson.title}
                            </h3>

                            <div className="space-y-2">
                                {lessonMaterials.length === 0 ? (
                                    <p className="text-sm text-white/60">
                                        No materials attached to this lesson.
                                    </p>
                                ) : (
                                    lessonMaterials.map(renderMaterial)
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>
        </GlassCard>
    );
}