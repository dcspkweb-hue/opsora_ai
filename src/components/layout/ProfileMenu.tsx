"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Camera, Loader2, Trash2 } from "lucide-react";
import { Avatar, Field, Input, Modal, useConfirm, useToast } from "@/components/ui/kit";
import { Button } from "@/components/ui/primitives";

type Profile = {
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

const MAX_BYTES = 2 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

async function readError(res: Response, fallback: string) {
  const data: { error?: string } = await res.json().catch(() => ({}));
  return data.error || fallback;
}

/** The user chip in the top bar. Clicking it opens "My profile" to edit name, phone and photo. */
export function ProfileMenu({ name, company, role, avatarUrl }: { name: string; company: string; role: string; avatarUrl: string | null }) {
  const router = useRouter();
  const toast = useToast();
  const askConfirm = useConfirm();
  const fileInput = useRef<HTMLInputElement>(null);

  const [open, setOpen] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loadError, setLoadError] = useState("");
  const [form, setForm] = useState({ name: "", phone: "" });
  const [saving, setSaving] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  // Shown straight away after an upload; the server-rendered chip catches up on refresh.
  const [photo, setPhoto] = useState<string | null | undefined>(undefined);
  const [shownName, setShownName] = useState<string | null>(null);

  const currentPhoto = photo === undefined ? avatarUrl : photo;
  const currentName = shownName ?? name;

  async function openProfile() {
    setOpen(true);
    setLoadError("");
    try {
      const res = await fetch("/api/v1/profile", { cache: "no-store" });
      if (!res.ok) throw new Error(await readError(res, "Could not load your profile."));
      const data: Profile = await res.json();
      setProfile(data);
      setForm({ name: data.name, phone: data.phone });
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Could not load your profile.");
    }
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (form.name.trim().length < 2) {
      toast("Please enter your full name", "warning");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/v1/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: form.name.trim(), phone: form.phone.trim() }),
      });
      if (!res.ok) throw new Error(await readError(res, "Could not save your profile."));
      const data: Profile = await res.json();
      setProfile(data);
      setShownName(data.name);
      toast("Profile updated", "success");
      setOpen(false);
      router.refresh();
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not save your profile.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function upload(file: File) {
    if (!TYPES.includes(file.type)) {
      toast("Please choose a JPG, PNG, WebP or GIF image", "warning");
      return;
    }
    if (file.size > MAX_BYTES) {
      toast("The image must be 2 MB or smaller", "warning");
      return;
    }
    setPhotoBusy(true);
    try {
      const body = new FormData();
      body.append("avatar", file);
      const res = await fetch("/api/v1/profile/avatar", { method: "POST", body });
      if (!res.ok) throw new Error(await readError(res, "Could not upload the photo."));
      const data: { avatarUrl: string } = await res.json();
      setPhoto(data.avatarUrl);
      toast("Photo uploaded", "success");
      router.refresh();
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not upload the photo.", "error");
    } finally {
      setPhotoBusy(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  async function removePhoto() {
    if (!(await askConfirm({ title: "Remove photo?", message: "Your initials will be shown instead.", confirmLabel: "Remove" }))) return;
    setPhotoBusy(true);
    try {
      const res = await fetch("/api/v1/profile/avatar", { method: "DELETE" });
      if (!res.ok) throw new Error(await readError(res, "Could not remove the photo."));
      setPhoto(null);
      toast("Photo removed", "success");
      router.refresh();
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not remove the photo.", "error");
    } finally {
      setPhotoBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={openProfile}
        aria-haspopup="dialog"
        title="My profile"
        className="glass-strong flex h-11 items-center gap-2.5 rounded-full pl-1.5 pr-1.5 transition hover:border-gold-500/70 sm:pr-4"
      >
        {currentPhoto ? (
          <Avatar name={currentName} size={32} src={currentPhoto} />
        ) : (
          <span className="grid size-8 place-items-center rounded-full bg-gradient-to-br from-gold-300 to-gold-500 text-xs font-bold text-navy-900">
            {currentName.split(" ").map((p) => p[0]).slice(0, 2).join("")}
          </span>
        )}
        <span className="hidden text-left leading-tight sm:block">
          <span className="block max-w-40 truncate text-sm font-semibold">{currentName}</span>
          <span className="block max-w-40 truncate text-[11px] text-white/65">{`${company} · ${role.toLowerCase()}`}</span>
        </span>
      </button>

      <Modal open={open} onClose={() => setOpen(false)} title="My profile">
        {loadError ? (
          <div className="space-y-4">
            <p className="rounded-2xl bg-red-400/10 p-4 text-sm text-red-300">{loadError}</p>
            <Button onClick={openProfile}>Try again</Button>
          </div>
        ) : !profile ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-white/70">
            <Loader2 size={16} className="animate-spin" /> Loading your profile…
          </div>
        ) : (
          <form onSubmit={save} className="space-y-5">
            <div className="flex flex-col items-center gap-4 rounded-2xl bg-navy-700/[0.04] p-4 sm:flex-row sm:items-center">
              <div className="relative">
                <Avatar name={profile.name} size={84} src={currentPhoto} />
                {photoBusy && (
                  <span className="absolute inset-0 grid place-items-center rounded-full bg-navy-900/50 text-[#fffdf9]">
                    <Loader2 size={20} className="animate-spin" />
                  </span>
                )}
              </div>
              <div className="min-w-0 flex-1 text-center sm:text-left">
                <p className="truncate font-semibold">{profile.name}</p>
                <p className="truncate text-xs text-white/70">{profile.email}</p>
                <div className="mt-3 flex flex-wrap justify-center gap-2 sm:justify-start">
                  <input
                    ref={fileInput}
                    type="file"
                    accept={TYPES.join(",")}
                    className="sr-only"
                    aria-label="Upload a profile photo"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void upload(file);
                    }}
                  />
                  <Button type="button" variant="gold" className="px-3.5 py-1.5 text-xs" disabled={photoBusy} onClick={() => fileInput.current?.click()}>
                    <Camera size={14} /> {currentPhoto ? "Change photo" : "Upload photo"}
                  </Button>
                  {currentPhoto && (
                    <Button type="button" className="px-3.5 py-1.5 text-xs" disabled={photoBusy} onClick={removePhoto}>
                      <Trash2 size={14} /> Remove
                    </Button>
                  )}
                </div>
                <p className="mt-2 text-[11px] text-white/60">JPG, PNG, WebP or GIF · up to 2 MB</p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Field label="Full name">
                  <Input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} autoComplete="name" required minLength={2} maxLength={80} />
                </Field>
              </div>
              {profile.hasEmployeeRecord && (
                <div className="sm:col-span-2">
                  <Field label="Phone">
                    <Input value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} autoComplete="tel" inputMode="tel" maxLength={30} placeholder="0300 1234567" />
                  </Field>
                </div>
              )}
              <ReadOnly label="Email" value={profile.email} />
              <ReadOnly label="Role" value={profile.role.charAt(0) + profile.role.slice(1).toLowerCase()} />
              <ReadOnly label="Company" value={profile.company} />
              {profile.hasEmployeeRecord && <ReadOnly label="Job · Branch" value={[profile.jobTitle, profile.branch].filter(Boolean).join(" · ") || "Not set"} />}
            </div>
            <p className="text-[11px] text-white/60">Email, role, job title and branch are managed by your company admin.</p>

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button type="button" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" variant="gold" disabled={saving}>
                {saving && <Loader2 size={15} className="animate-spin" />} Save changes
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}

function ReadOnly({ label, value }: { label: string; value: string }) {
  return (
    <div className="glass-inset rounded-xl px-3 py-2.5">
      <div className="text-[11px] text-white/65">{label}</div>
      <div className="mt-0.5 truncate text-sm font-medium">{value}</div>
    </div>
  );
}
