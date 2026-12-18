import { getSession } from "@/server/auth/session";
import { ProfileMenu } from "./ProfileMenu";

/** Server component: signed-in user's name/company. Streams in (wrapped in <Suspense> by the layout). */
export async function UserChip() {
  const s = await getSession();
  if (!s) {
    return (
      <div className="glass-strong flex h-11 items-center gap-2.5 rounded-full pl-1.5 pr-4">
        <span className="grid size-8 place-items-center rounded-full bg-gradient-to-br from-gold-300 to-gold-500 text-xs font-bold text-navy-900">G</span>
        <span className="hidden text-[11px] text-white/65 sm:block">Not signed in</span>
      </div>
    );
  }
  return <ProfileMenu name={s.name} company={s.company} role={s.role} avatarUrl={s.avatarUrl} />;
}

export function UserChipSkeleton() {
  return <div className="glass-strong skeleton h-11 w-44 rounded-full" />;
}
