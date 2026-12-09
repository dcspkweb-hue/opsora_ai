import { getSession } from "@/server/auth/session";

/** Server component: signed-in user's name/company. Streams in (wrapped in <Suspense> by the layout). */
export async function UserChip() {
  const s = await getSession();
  const name = s?.name ?? "Guest";
  const initials = name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("");
  return (
    <div className="glass-strong flex h-11 items-center gap-2.5 rounded-full pl-1.5 pr-4">
      <span className="grid size-8 place-items-center rounded-full bg-gradient-to-br from-gold-300 to-gold-500 text-xs font-bold text-navy-900">{initials}</span>
      <span className="hidden leading-tight sm:block">
        <span className="block text-sm font-semibold">{name}</span>
        <span className="block text-[11px] text-white/50">{s ? `${s.company} · ${s.role.toLowerCase()}` : "Not signed in"}</span>
      </span>
    </div>
  );
}

export function UserChipSkeleton() {
  return <div className="glass-strong skeleton h-11 w-44 rounded-full" />;
}
