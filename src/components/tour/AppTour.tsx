"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  BarChart3,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Compass,
  KanbanSquare,
  LayoutDashboard,
  Megaphone,
  MessageCircle,
  MessagesSquare,
  Rocket,
  Settings,
  Sparkles,
  Ticket,
  Wallet,
  Users,
  Workflow,
  X,
} from "lucide-react";
import { brand } from "@/config/brand";
import type { FeatureKey } from "@/config/features";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/primitives";
import { useFeatureFlags, type AppRole } from "@/components/layout/FeatureFlags";

type TourStep = {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  highlights: string[];
  /** Page the tour opens for this step. */
  href?: string;
  /** Menu item to spotlight (defaults to href). */
  spot?: string;
  icon: typeof Compass;
  minRole?: AppRole;
  feature?: FeatureKey;
  tip?: string;
};

const ALL_STEPS: TourStep[] = [
  {
    id: "dashboard",
    title: "Command Centre",
    subtitle: "Your live operations snapshot",
    description: "Start the day here: who is clocked in right now, who is late, shift coverage and what needs your approval, for the branches you look after.",
    highlights: ["\"Clocked in now\" updates live, biometric punches included", "Pending leave, open shifts and alerts in one queue", "A 7-day trend of rostered vs. present staff"],
    href: "/dashboard",
    icon: LayoutDashboard,
    minRole: "MANAGER",
    tip: "Numbers refresh by themselves: no need to reload.",
  },
  {
    id: "shifts",
    title: "Shifts",
    subtitle: "Rosters and clock-in",
    description: "Plan the week, publish it to your team and fill open shifts. Staff clock in and out here, or on a biometric machine.",
    highlights: ["Weekly roster per branch, published in one click", "Open shifts staff can pick up", "Real coverage and overtime per week"],
    href: "/shifts",
    icon: CalendarClock,
    feature: "shifts",
  },
  {
    id: "attendance",
    title: "Attendance",
    subtitle: "Every day, every punch",
    description: "One tab per day of the week shows who came, who was late, who forgot to clock out and who was rostered but never came.",
    highlights: ["Daily tabs with accurate present / late / missing counts", "Biometric clock-ins appear in real time", "Exceptions to review, correct and close"],
    href: "/attendance",
    icon: Clock3,
    feature: "shifts",
    tip: "Clocked in on the machine? It shows here within seconds.",
  },
  {
    id: "people",
    title: "People & Leave",
    subtitle: "Directory, documents and leave",
    description: "Every employee in one place: profile, branch, documents and leave balance. Leave requests come here for approval.",
    highlights: ["Add, edit and filter employees by branch", "Approve or reject leave with a full audit trail", "Invite people to their own Opsora account"],
    href: "/people",
    icon: Users,
    feature: "people",
  },
  {
    id: "tasks",
    title: "Task boards",
    subtitle: "Work your team can see",
    description: "Boards with columns, cards, members and labels, so everyone knows what to do next and what is done.",
    highlights: ["Drag cards across your own columns", "Assign members, labels and due dates", "Progress per board at a glance"],
    href: "/tasks",
    icon: KanbanSquare,
    feature: "tasks",
  },
  {
    id: "chat",
    title: "Team chat",
    subtitle: "Talk without leaving Opsora",
    description: "One-to-one and group conversations inside your company. New employees join the right chats automatically.",
    highlights: ["Direct messages and groups", "Unread counts in the bell", "Only your company, never outside"],
    href: "/chat",
    icon: MessagesSquare,
    feature: "chat",
  },
  {
    id: "tickets",
    title: "Tickets",
    subtitle: "Requests that get done",
    description: "Raise a request (IT, maintenance, HR, anything), give it an owner and follow it until it is closed.",
    highlights: ["Priorities, owners and status", "Comments on every ticket", "Notifications when something changes"],
    href: "/tickets",
    icon: Ticket,
    feature: "tickets",
  },
  {
    id: "payroll",
    title: "Payroll",
    subtitle: "Month-end salaries, worked out for you",
    description: "Set each employee's salary, allowances and deductions. At month end Opsora works out pay from attendance, leave and late arrivals; managers send it to the owner, who finalizes it.",
    highlights: ["Absences, unpaid leave and lates counted", "Managers send, owners approve and lock", "CSV export for the bank or accountant"],
    href: "/payroll",
    icon: Wallet,
    feature: "payroll",
    minRole: "MANAGER",
  },
  {
    id: "academy",
    title: "Academy",
    subtitle: "Training that sticks",
    description: "Courses with lessons, materials and quizzes. Assign them with due dates and see who completed what.",
    highlights: ["Course builder with lessons and files", "Quizzes with pass scores", "Progress and due dates per employee"],
    href: "/academy",
    icon: BookOpen,
    feature: "academy",
  },
  {
    id: "connect",
    title: "Connect",
    subtitle: "Announcements everyone reads",
    description: "Post updates to the whole company or one branch, and ask people to acknowledge what matters.",
    highlights: ["Company-wide or per-branch posts", "Read and acknowledgement tracking", "Comments for questions"],
    href: "/connect",
    icon: Megaphone,
    feature: "connect",
  },
  {
    id: "pulse",
    title: "Pulse",
    subtitle: "Reviews and goals",
    description: "Run review cycles, rate performance and keep individual and team goals moving.",
    highlights: ["Review cycles you can close and archive", "Ratings with comments", "Goals with progress"],
    href: "/pulse",
    icon: Activity,
    feature: "pulse",
  },
  {
    id: "insights",
    title: "Insights",
    subtitle: "Labour analytics",
    description: "Charts and numbers on attendance, punctuality, coverage and training, per branch, for better decisions.",
    highlights: ["Attendance rate and trends", "Branch comparisons", "Exportable views for leadership"],
    href: "/insights",
    icon: BarChart3,
    minRole: "MANAGER",
    feature: "insights",
  },
  {
    id: "automations",
    title: "Automations",
    subtitle: "Rules that act for you",
    description: "Let Opsora follow up on late arrivals, missing clock-outs and leave so your managers don't have to.",
    highlights: ["Rule-based triggers on attendance and leave", "Fewer manual reminders"],
    href: "/automations",
    icon: Workflow,
    minRole: "MANAGER",
    feature: "automations",
  },
  {
    id: "whatsapp",
    title: "WhatsApp AI",
    subtitle: "Settings → Integrations",
    description: "Link your WhatsApp with a QR code. The AI answers customers and staff in their own language, follows up politely, and can even take calls with a natural ElevenLabs voice.",
    highlights: ["Drafts for you to approve, or answers by itself", "Hands complaints and hard questions to you", "Voice messages, missed calls and live AI calls"],
    href: "/settings?tab=integrations&whatsapp=connection",
    spot: "/settings",
    icon: MessageCircle,
    minRole: "MANAGER",
    feature: "whatsapp",
    tip: "Your WhatsApp chats stay private to you: not even the owner can read them.",
  },
  {
    id: "settings",
    title: "Settings",
    subtitle: "Your workspace, your rules",
    description: "Company details, branches, attendance rules, roles, invitations, integrations like biometric machines, and which modules are switched on.",
    highlights: ["Branches and attendance policies", "Roles, invitations and audit logs", "Turn modules on or off for everyone"],
    href: "/settings",
    icon: Settings,
  },
];

const STEP_KEY = "opsora_tour_step";
const SEEN_KEY = "opsora_tour_seen";
type Rect = { top: number; left: number; width: number; height: number };

export function AppTour({ open, onClose, onAskOra }: { open: boolean; onClose: () => void; onAskOra?: () => void }) {
  const router = useRouter();
  const { role, isOn, hasRole } = useFeatureFlags();

  // Only what this person can actually open: their role and the company's switched-on modules.
  const steps = useMemo(() => ALL_STEPS.filter((s) => (!s.minRole || hasRole(s.minRole)) && (!s.feature || isOn(s.feature))), [hasRole, isOn]);
  /** 0 is the welcome screen, steps.length + 1 the finish screen. */
  const last = steps.length + 1;
  const [index, setIndex] = useState(() => {
    if (typeof window === "undefined") return 0;
    const saved = Number(window.localStorage.getItem(STEP_KEY));
    return Number.isFinite(saved) && saved > 0 ? saved : 0;
  });
  const at = Math.min(index, last);
  const step = at >= 1 && at <= steps.length ? steps[at - 1] : null;
  const [spot, setSpot] = useState<Rect | null>(null);

  const go = useCallback((next: number) => {
    const clamped = Math.max(0, Math.min(last, next));
    setIndex(clamped);
    try {
      window.localStorage.setItem(STEP_KEY, String(clamped));
    } catch {
      /* storage may be blocked */
    }
  }, [last]);

  const finish = useCallback(() => {
    try {
      window.localStorage.setItem(SEEN_KEY, "1");
      window.localStorage.removeItem(STEP_KEY);
    } catch {
      /* storage may be blocked */
    }
    setIndex(0);
    onClose();
  }, [onClose]);

  // Open the page of the step.
  useEffect(() => {
    if (open && step?.href) router.push(step.href);
  }, [open, step?.href, router]);

  // Spotlight the menu item of the step, and follow it when the window changes.
  useEffect(() => {
    if (!open || !step) return;
    const target = step.spot ?? step.href?.split("?")[0];
    let frame = 0;
    let tries = 0;
    const measure = () => {
      const el = target ? document.querySelector<HTMLElement>(`aside a[href="${target}"]`) : null;
      const r = el?.getBoundingClientRect();
      setSpot(r && r.width > 0 && r.height > 0 ? { top: r.top - 6, left: r.left - 6, width: r.width + 12, height: r.height + 12 } : null);
      // The menu may still be rendering after navigation.
      if (!r?.width && tries++ < 30) frame = requestAnimationFrame(measure);
    };
    measure();
    const again = () => measure();
    window.addEventListener("resize", again);
    window.addEventListener("scroll", again, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", again);
      window.removeEventListener("scroll", again, true);
    };
  }, [open, step]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") go(at + 1);
      if (e.key === "ArrowLeft") go(at - 1);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose, go, at]);

  if (!open) return null;

  // ---------- Welcome ----------
  if (at === 0)
    return (
      <div className="fixed inset-0 z-50 grid place-items-center bg-navy-950/55 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="App tour">
        <div className="glass-strong relative w-full max-w-xl animate-reveal overflow-hidden rounded-[28px] border border-gold-400/30 p-6 shadow-2xl sm:p-8">
          <div className="pointer-events-none absolute -right-16 -top-16 size-56 rounded-full bg-gold-400/20 blur-3xl" />
          <button onClick={onClose} className="absolute right-4 top-4 grid size-8 place-items-center rounded-full text-white/60 transition hover:bg-white/10 hover:text-white" aria-label="Close tour">
            <X size={16} />
          </button>
          <span className="grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-gold-300 to-gold-500 text-navy-900 shadow-lg">
            <Compass size={28} />
          </span>
          <h2 className="mt-4 text-2xl font-semibold text-white">Welcome to {brand.product}</h2>
          <p className="mt-2 text-sm leading-relaxed text-white/75">
            A quick, {steps.length}-stop walk through the workspace{role ? ` as ${role.charAt(0) + role.slice(1).toLowerCase()}` : ""}. Each stop opens the real page and lights up where it lives in the menu.
          </p>
          <div className="mt-5 flex flex-wrap gap-1.5">
            {steps.map((s, i) => {
              const Icon = s.icon;
              return (
                <button key={s.id} type="button" onClick={() => go(i + 1)} className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-white/80 transition hover:border-gold-400/50 hover:text-white">
                  <Icon size={12} className="text-gold-600" /> {s.title}
                </button>
              );
            })}
          </div>
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-white/50">Tip: use ← → on your keyboard, Esc to close.</span>
            <div className="flex gap-2">
              <Button variant="ghost" onClick={finish} className="h-10 px-4 text-sm">
                Maybe later
              </Button>
              <Button variant="gold" onClick={() => go(1)} className="h-10 px-5 text-sm">
                Start the tour <ChevronRight size={15} />
              </Button>
            </div>
          </div>
        </div>
      </div>
    );

  // ---------- Finish ----------
  if (!step)
    return (
      <div className="fixed inset-0 z-50 grid place-items-center bg-navy-950/55 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Tour finished">
        <div className="glass-strong w-full max-w-md animate-reveal rounded-[28px] border border-gold-400/30 p-6 text-center shadow-2xl sm:p-8">
          <span className="mx-auto grid size-14 place-items-center rounded-full bg-emerald-500/15 text-emerald-600">
            <Rocket size={28} />
          </span>
          <h2 className="mt-4 text-xl font-semibold text-white">You&apos;re all set</h2>
          <p className="mt-1 text-sm text-white/70">Good first steps for your workspace:</p>
          <ul className="mx-auto mt-4 max-w-xs space-y-2 text-left text-sm text-white/80">
            {[
              hasRole("MANAGER") ? "Add your branches and employees" : "Check your next shift",
              hasRole("MANAGER") && isOn("shifts") ? "Publish this week's roster" : "Clock in when your shift starts",
              hasRole("MANAGER") && isOn("whatsapp") ? "Link WhatsApp and let the AI answer" : "Say hello in Team chat",
            ].map((t) => (
              <li key={t} className="flex items-start gap-2">
                <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-600" /> {t}
              </li>
            ))}
          </ul>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Button variant="glass" onClick={() => go(1)} className="h-10 px-4 text-sm">
              Replay
            </Button>
            {onAskOra && (
              <Button
                variant="glass"
                onClick={() => {
                  finish();
                  onAskOra();
                }}
                className="h-10 px-4 text-sm"
              >
                <Sparkles size={15} /> Ask {brand.assistant}
              </Button>
            )}
            <Button variant="gold" onClick={finish} className="h-10 px-5 text-sm">
              Finish
            </Button>
          </div>
        </div>
      </div>
    );

  // ---------- A stop ----------
  const Icon = step.icon;
  const progress = Math.round((at / steps.length) * 100);
  return (
    <>
      {spot && (
        <div
          aria-hidden
          className="pointer-events-none fixed z-[45] rounded-2xl ring-2 ring-gold-400 transition-all duration-300 ease-out"
          style={{ top: spot.top, left: spot.left, width: spot.width, height: spot.height, boxShadow: "0 0 0 4px rgba(251,174,68,0.25), 0 0 32px 6px rgba(251,174,68,0.45)" }}
        >
          <span className="absolute -right-1.5 -top-1.5 size-3 animate-ping rounded-full bg-gold-400" />
        </div>
      )}
      <div className="fixed inset-x-3 bottom-3 z-50 sm:inset-x-auto sm:bottom-5 sm:right-5 sm:w-[420px]" role="dialog" aria-label={`Tour: ${step.title}`}>
        <div key={step.id} className="glass-strong relative animate-reveal rounded-3xl border border-gold-400/30 p-5 shadow-2xl">
          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 rounded-full border border-gold-400/30 bg-gold-400/10 px-3 py-1 text-xs font-medium text-gold-700">
              <Compass size={13} /> Guided tour · {at}/{steps.length}
            </span>
            <button onClick={onClose} className="grid size-8 place-items-center rounded-full text-white/50 transition hover:bg-white/10 hover:text-white" aria-label="Pause tour" title="Pause: the tour continues here next time">
              <X size={16} />
            </button>
          </div>

          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-gradient-to-r from-gold-400 to-amber-300 transition-all duration-500" style={{ width: `${progress}%` }} />
          </div>

          <div className="mt-4 flex items-start gap-3">
            <div className="grid size-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-gold-300 to-gold-500 text-navy-900 shadow">
              <Icon size={20} />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-semibold leading-tight text-white">{step.title}</h2>
              <p className="text-xs text-gold-700">{step.subtitle}</p>
            </div>
          </div>

          <p className="mt-3 text-sm leading-relaxed text-white/80">{step.description}</p>

          <ul className="mt-3 space-y-1.5 rounded-2xl border border-white/10 bg-white/5 p-3">
            {step.highlights.map((item) => (
              <li key={item} className="flex items-start gap-2 text-xs text-white/80">
                <CheckCircle2 size={13} className="mt-0.5 shrink-0 text-emerald-600" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
          {step.tip && (
            <p className="mt-2 flex items-start gap-1.5 text-xs text-white/60">
              <Sparkles size={12} className="mt-0.5 shrink-0 text-gold-600" /> {step.tip}
            </p>
          )}

          {/* Dots: jump to any stop. */}
          <div className="mt-4 flex flex-wrap justify-center gap-1.5" role="tablist" aria-label="Tour stops">
            {steps.map((s, i) => (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={i + 1 === at}
                aria-label={s.title}
                title={s.title}
                onClick={() => go(i + 1)}
                className={cn("h-1.5 rounded-full transition-all", i + 1 === at ? "w-5 bg-gold-400" : i + 1 < at ? "w-1.5 bg-gold-400/50" : "w-1.5 bg-white/20 hover:bg-white/40")}
              />
            ))}
          </div>

          <div className="mt-4 flex items-center justify-between gap-2">
            <Button variant="glass" onClick={() => go(at - 1)} className="h-9 px-3 text-xs">
              <ChevronLeft size={14} /> {at === 1 ? "Intro" : "Back"}
            </Button>
            <button type="button" onClick={finish} className="text-xs font-medium text-white/50 hover:text-white">
              Skip tour
            </button>
            <Button variant="gold" onClick={() => go(at + 1)} className="h-9 px-4 text-xs">
              {at === steps.length ? "Finish" : "Next"} <ChevronRight size={14} />
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}
