"use client";

import { useCallback, useEffect, useState } from "react";
import { Building2, Pencil, Trash2 } from "lucide-react";

type DepartmentRow = {
  id: string;
  name: string;
  _count: {
    employees: number;
  };
};

const inputClass =
  "w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-sm text-white placeholder:text-white/40 focus:border-amber-400/60 focus:outline-none";

const buttonClass =
  "rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-white/10 disabled:opacity-50";

const primaryButtonClass =
  "rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-semibold text-slate-950 transition hover:bg-amber-300 disabled:opacity-50";

export function DepartmentSettings({ canManage }: { canManage: boolean }) {
  const [departments, setDepartments] = useState<DepartmentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [newName, setNewName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");

  const loadDepartments = useCallback(async () => {
    setError("");
    try {
      const res = await fetch("/api/v1/settings/departments", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Could not load departments.");
      setDepartments(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load departments.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/v1/settings/departments", { cache: "no-store" })
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        if (!active) return;
        if (!ok) throw new Error(data?.error || "Could not load departments.");
        setDepartments(Array.isArray(data) ? data : []);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Could not load departments.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newName.trim();
    if (name.length < 2 || saving) return;
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const res = await fetch("/api/v1/settings/departments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Could not create department.");
      setNewName("");
      setSuccess(`Department "${data.name}" created.`);
      await loadDepartments();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create department.");
    } finally {
      setSaving(false);
    }
  };

  const handleUpdate = async (id: string) => {
    const name = editingName.trim();
    if (name.length < 2 || saving) return;
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const res = await fetch(`/api/v1/settings/departments/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Could not update department.");
      setEditingId(null);
      setEditingName("");
      setSuccess(`Department renamed to "${data.name}".`);
      await loadDepartments();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update department.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (dept: DepartmentRow) => {
    if (saving) return;
    const message =
      dept._count.employees > 0
        ? `Delete "${dept.name}"? ${dept._count.employees} employee(s) will be unassigned (not deleted).`
        : `Delete "${dept.name}"?`;
    if (!window.confirm(message)) return;

    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const res = await fetch(`/api/v1/settings/departments/${encodeURIComponent(dept.id)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Could not delete department.");
      setSuccess(
        data.unassignedEmployees > 0
          ? `Department "${dept.name}" deleted. ${data.unassignedEmployees} employee(s) unassigned.`
          : `Department "${dept.name}" deleted.`,
      );
      await loadDepartments();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete department.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-white/65">
          Create and manage company departments. Assigned employees are kept safe if a department is renamed or deleted.
        </p>
        <span className="text-xs text-white/50">
          {departments.length} department{departments.length === 1 ? "" : "s"}
        </span>
      </div>

      {error && (
        <p className="rounded-xl border border-red-400/30 bg-red-500/10 px-3 py-2 text-xs text-red-200">
          {error}
        </p>
      )}
      {success && (
        <p className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
          {success}
        </p>
      )}

      {canManage && (
        <form onSubmit={handleCreate} className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            className={`${inputClass} flex-1 min-w-[220px]`}
            placeholder="New department name (e.g. Engineering, HR, Operations)"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            maxLength={100}
            required
          />
          <button
            type="submit"
            className={primaryButtonClass}
            disabled={saving || newName.trim().length < 2}
          >
            {saving ? "Adding..." : "Add department"}
          </button>
        </form>
      )}

      {loading ? (
        <p className="text-sm text-white/55">Loading departments...</p>
      ) : departments.length === 0 ? (
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-6 text-center text-sm text-white/60">
          <Building2 className="mx-auto mb-2 text-white/40" size={20} />
          No departments created yet.
        </div>
      ) : (
        <div className="space-y-2">
          {departments.map((dept) => (
            <div
              key={dept.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3"
            >
              {editingId === dept.id ? (
                <div className="flex flex-1 flex-wrap items-center gap-2">
                  <input
                    type="text"
                    className={`${inputClass} flex-1 min-w-[180px]`}
                    value={editingName}
                    onChange={(e) => setEditingName(e.target.value)}
                    maxLength={100}
                    autoFocus
                  />
                  <button
                    type="button"
                    className={primaryButtonClass}
                    disabled={saving || editingName.trim().length < 2}
                    onClick={() => void handleUpdate(dept.id)}
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    className={buttonClass}
                    disabled={saving}
                    onClick={() => {
                      setEditingId(null);
                      setEditingName("");
                    }}
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <>
                  <div>
                    <p className="text-sm font-medium text-white">{dept.name}</p>
                    <p className="text-xs text-white/50">
                      {dept._count.employees} employee{dept._count.employees === 1 ? "" : "s"}
                    </p>
                  </div>
                  {canManage && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        className={buttonClass}
                        disabled={saving}
                        onClick={() => {
                          setEditingId(dept.id);
                          setEditingName(dept.name);
                        }}
                      >
                        <span className="inline-flex items-center gap-1">
                          <Pencil size={12} /> Edit
                        </span>
                      </button>
                      <button
                        type="button"
                        className="rounded-xl border border-red-400/25 bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-200 transition hover:bg-red-500/20 disabled:opacity-50"
                        disabled={saving}
                        onClick={() => void handleDelete(dept)}
                      >
                        <span className="inline-flex items-center gap-1">
                          <Trash2 size={12} /> Delete
                        </span>
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
