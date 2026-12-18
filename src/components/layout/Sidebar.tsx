
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Building2,
  Check,
  ChevronDown,
  Loader2,
  LogOut,
} from "lucide-react";
import { navigation } from "@/config/navigation";
import { featureForPath } from "@/config/features";
import { useFeatureFlags } from "./FeatureFlags";
import { Logo } from "@/components/brand/Logo";
import { cn } from "@/lib/utils";
import { NavIcon } from "./icons";

type CompanyMembership = {
  membershipId: string;
  companyId: string;
  companyName: string;
  role: string;
  isActive: boolean;
};

export function Sidebar({
  open,
  onNavigate,
}: {
  open: boolean;
  onNavigate: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { isOn, hasRole } = useFeatureFlags();
  // Only what this user may open: modules that are switched on, and manager-only
  // pages once we know the user is at least a manager.
  const groups = navigation
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => isOn(featureForPath(item.href)) && (!item.managerOnly || hasRole("MANAGER"))),
    }))
    .filter((group) => group.items.length > 0);

  const [companies, setCompanies] = useState<CompanyMembership[]>([]);
  const [companiesLoading, setCompaniesLoading] = useState(true);
  const [companiesError, setCompaniesError] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [switchingId, setSwitchingId] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function loadCompanies() {
      try {
        const response = await fetch("/api/v1/companies/memberships", {
          signal: controller.signal,
          cache: "no-store",
        });

        if (!response.ok) {
          throw new Error("Unable to load your companies.");
        }

        const data: CompanyMembership[] = await response.json();
        setCompanies(data);
        setCompaniesError("");
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") {
          return;
        }

        setCompaniesError(
          error instanceof Error
            ? error.message
            : "Unable to load your companies.",
        );
      } finally {
        if (!controller.signal.aborted) {
          setCompaniesLoading(false);
        }
      }
    }

    loadCompanies();

    return () => controller.abort();
  }, []);

  const activeCompany = companies.find((company) => company.isActive);

  const switchCompany = async (membershipId: string) => {
    if (switchingId) return;

    if (companies.find((company) => company.membershipId === membershipId)?.isActive) {
      setDropdownOpen(false);
      return;
    }

    setSwitchingId(membershipId);
    setCompaniesError("");

    try {
      const response = await fetch("/api/v1/companies/switch", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ membershipId }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to switch company.");
      }

      setDropdownOpen(false);
      onNavigate();
      // router.replace("/dashboard");
      // router.refresh();
      window.location.assign("/dashboard");
    } catch (error) {
      setCompaniesError(
        error instanceof Error
          ? error.message
          : "Unable to switch company.",
      );
    } finally {
      setSwitchingId(null);
    }
  };

  const logout = async () => {
    await fetch("/api/v1/auth/logout", { method: "POST" });
    router.push("/login");
  };

  return (
    <aside
      className={cn(
        "fixed inset-y-3 left-3 z-40 flex w-[248px] flex-col rounded-[var(--radius-glass)] bg-[linear-gradient(180deg,#2d2968,#1a1744)] p-4 text-white shadow-[0_24px_60px_-20px_rgba(19,17,47,0.7)] ring-1 ring-white/10 [--color-white:#fffdf9] transition-transform duration-300 lg:translate-x-0 animate-reveal",
        open ? "translate-x-0" : "-translate-x-[110%]",
      )}
    >
      <Logo className="px-1 pb-5 pt-1" />

      {/* Company switcher */}
      <div className="relative mb-5">
        <button
          type="button"
          onClick={() => setDropdownOpen((value) => !value)}
          disabled={companiesLoading || companies.length === 0}
          aria-expanded={dropdownOpen}
          aria-haspopup="true"
          className="flex w-full items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.04] p-3 text-left transition hover:border-gold-400/30 hover:bg-white/[0.07] disabled:cursor-wait disabled:opacity-60"
        >
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-gold-400/15 text-gold-300">
            <Building2 size={17} />
          </span>

          <span className="min-w-0 flex-1">
            <span className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-white/60">
              Workspace
            </span>
            <span className="block truncate text-sm font-semibold text-white">
              {companiesLoading
                ? "Loading companies..."
                : activeCompany?.companyName ?? "No company"}
            </span>
            <span className="block truncate text-[11px] capitalize text-white/65">
              {activeCompany?.role.toLowerCase() ?? ""}
            </span>
          </span>

          {companiesLoading ? (
            <Loader2 size={15} className="animate-spin text-white/65" />
          ) : (
            <ChevronDown
              size={16}
              className={cn(
                "shrink-0 text-white/65 transition-transform",
                dropdownOpen && "rotate-180",
              )}
            />
          )}
        </button>

        {dropdownOpen && (
          <div className="absolute left-0 right-0 top-full z-50 mt-2 overflow-hidden rounded-2xl border border-white/10 bg-navy-800 p-1.5 shadow-2xl">
            <p className="px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/60">
              Your companies
            </p>

            {companies.map((company) => {
              const isSwitching =
                switchingId === company.membershipId;

              return (
                <button
                  key={company.membershipId}
                  type="button"
                  disabled={!!switchingId}
                  onClick={() => switchCompany(company.membershipId)}
                  className={cn(
                    "flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition",
                    company.isActive
                      ? "bg-gold-400/10 text-white"
                      : "text-white/80 hover:bg-white/[0.06] hover:text-white",
                    "disabled:cursor-wait disabled:opacity-60",
                  )}
                >
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-white/[0.06]">
                    {isSwitching ? (
                      <Loader2 size={15} className="animate-spin text-gold-300" />
                    ) : (
                      <Building2 size={15} />
                    )}
                  </span>

                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">
                      {company.companyName}
                    </span>
                    <span className="block text-[11px] capitalize text-white/60">
                      {company.role.toLowerCase()}
                    </span>
                  </span>

                  {company.isActive && (
                    <Check size={16} className="shrink-0 text-gold-300" />
                  )}
                </button>
              );
            })}
          </div>
        )}

        {companiesError && (
          <p className="mt-2 px-2 text-xs text-[#ffb4b4]" role="alert">
            {companiesError}
          </p>
        )}
      </div>

      <nav className="scroll-dark flex-1 space-y-5 overflow-y-auto pr-1">
        {groups.map((group, gi) => (
          <div key={gi}>
            {group.title && (
              <div className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-white/60">
                {group.title}
              </div>
            )}

            <ul className="space-y-1">
              {group.items.map((item, ii) => {
                const active =
                  pathname === item.href ||
                  pathname.startsWith(`${item.href}/`);

                return (
                  <li
                    key={item.href}
                    className="animate-reveal"
                    style={{
                      animationDelay: `${150 + (gi * 4 + ii) * 40}ms`,
                    }}
                  >
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      className={cn(
                        "group flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-medium transition",
                        active
                          ? "bg-white/15 text-white shadow-[inset_3px_0_0_0_var(--color-gold-400)]"
                          : "text-white/75 hover:bg-white/10 hover:text-white",
                      )}
                    >
                      <span
                        className={cn(
                          "grid size-7 place-items-center rounded-full transition",
                          active
                            ? "bg-gold-400 text-navy-900 shadow-[0_0_18px_rgba(251,174,68,0.6)]"
                            : "bg-white/10 group-hover:text-gold-300",
                        )}
                      >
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

      <button
        onClick={logout}
        className="mt-4 flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm text-white/70 transition hover:bg-white/[0.06] hover:text-white"
      >
        <span className="grid size-7 place-items-center rounded-full bg-white/[0.06]">
          <LogOut size={15} />
        </span>
        Log out
      </button>
    </aside>
  );
}
