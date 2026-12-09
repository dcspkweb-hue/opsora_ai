"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { navigation } from "@/config/navigation";
import { Logo } from "@/components/brand/Logo";
import { cn } from "@/lib/utils";
import { NavIcon } from "./icons";

export function Sidebar({ open, onNavigate }: { open: boolean; onNavigate: () => void }) {
  const pathname = usePathname();
  const router = useRouter();

  const logout = async () => {
    await fetch("/api/v1/auth/logout", { method: "POST" });
    router.push("/login");
  };

  return (
    <aside
      className={cn(
        "glass fixed inset-y-3 left-3 z-40 flex w-[248px] flex-col rounded-[var(--radius-glass)] p-4 transition-transform duration-300 lg:translate-x-0 animate-reveal",
        open ? "translate-x-0" : "-translate-x-[110%]",
      )}
    >
      <Logo className="px-1 pb-5 pt-1" />
      <nav className="flex-1 space-y-5 overflow-y-auto pr-1">
        {navigation.map((group, gi) => (
          <div key={gi}>
            {group.title && <div className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-white/35">{group.title}</div>}
            <ul className="space-y-1">
              {group.items.map((item, ii) => {
                const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <li key={item.href} className="animate-reveal" style={{ animationDelay: `${150 + (gi * 4 + ii) * 40}ms` }}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      className={cn(
                        "group flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-medium transition",
                        active ? "glass-strong text-white" : "text-white/60 hover:bg-white/[0.06] hover:text-white",
                      )}
                    >
                      <span className={cn("grid size-7 place-items-center rounded-full transition", active ? "bg-gold-400 text-navy-900 shadow-[0_0_18px_rgba(251,174,68,0.6)]" : "bg-white/[0.06] group-hover:text-gold-300")}>
                        <NavIcon name={item.icon} size={15} />
                      </span>
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      <button onClick={logout} className="mt-4 flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm text-white/60 transition hover:bg-white/[0.06] hover:text-white">
        <span className="grid size-7 place-items-center rounded-full bg-white/[0.06]">
          <LogOut size={15} />
        </span>
        Log out
      </button>
    </aside>
  );
}
