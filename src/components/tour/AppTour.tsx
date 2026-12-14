"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  BarChart3,
  BookOpen,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Compass,
  LayoutDashboard,
  Megaphone,
  Settings,
  Sparkles,
  Users,
  Workflow,
  X,
} from "lucide-react";
import { brand } from "@/config/brand";
import { Button } from "@/components/ui/primitives";

type TourStep = {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  highlights: string[];
  href?: string;
  cta?: string;
  icon: typeof Compass;
};

const TOUR_STEPS: TourStep[] = [
  {
    id: "welcome",
    title: `Welcome to ${brand.product}`,
    subtitle: "Your AI-Powered Workforce Operations Platform",
    description:
      "Opsora AI brings attendance, shift scheduling, people directory, training academy, performance reviews, and an AI operations assistant together in one workspace.",
    highlights: [
      "Multi-branch workforce visibility in real time",
      "Role-based access for Owners, Managers, and Employees",
      "Built-in Ora AI copilot grounded in live company data",
    ],
    href: "/dashboard",
    cta: "Go to Command Centre",
    icon: Compass,
  },
  {
    id: "dashboard",
    title: "Command Centre",
    subtitle: "Live Operational Snapshot",
    description:
      "Start your day with real-time KPIs, attendance pulse, pending leave approvals, and an executive brief tailored to your branch scope.",
    highlights: [
      "Today's attendance, late arrivals, and shift coverage",
      "Pending leave & action queue at a glance",
      "Quick navigation to every operational module",
    ],
    href: "/dashboard",
    cta: "Open Command Centre",
    icon: LayoutDashboard,
  },
  {
    id: "people",
    title: "People & Leave",
    subtitle: "Employee Directory & Leave Management",
    description:
      "Manage employee profiles, branch assignments, user account linking, and leave requests with full audit logging.",
    highlights: [
      "Add, edit, and filter employees by branch or role",
      "Approve or reject leave requests with audit trail",
      "Link employees to workspace user accounts",
    ],
    href: "/people",
    cta: "Open People",
    icon: Users,
  },
  {
    id: "shifts",
    title: "Shifts & Attendance",
    subtitle: "Roster Scheduling & Clock-In",
    description:
      "Build weekly shift rosters, assign open shifts, and let staff clock in and out directly from their workspace.",
    highlights: [
      "Weekly roster view with branch filtering",
      "Create and assign open shifts in one click",
      "Self clock-in / clock-out tracking",
    ],
    href: "/shifts",
    cta: "Open Shifts",
    icon: CalendarClock,
  },
  {
    id: "academy",
    title: "Academy & Training",
    subtitle: "Courses, Materials & Quizzes",
    description:
      "Create structured training courses with lessons, downloadable materials, and pass-score quizzes to upskill your team.",
    highlights: [
      "Course builder with lessons and Cloudinary materials",
      "Interactive quizzes with configurable pass scores",
      "Track employee enrollment and completion progress",
    ],
    href: "/academy",
    cta: "Open Academy",
    icon: BookOpen,
  },
  {
    id: "pulse",
    title: "Pulse & Performance",
    subtitle: "Review Cycles & Goals",
    description:
      "Run structured performance review cycles, track team goals, and close or archive completed cycles cleanly.",
    highlights: [
      "Create and manage review cycles",
      "Track individual and team goals",
      "Close and archive past cycles for compliance",
    ],
    href: "/pulse",
    cta: "Open Pulse",
    icon: Activity,
  },
  {
    id: "connect",
    title: "Connect",
    subtitle: "Company Announcements & Feed",
    description:
      "Share important updates across branches, track read receipts and acknowledgements, and keep discussions organized.",
    highlights: [
      "Publish company-wide or branch-specific posts",
      "Track post reads, acknowledgements, and analytics",
      "Threaded comments for team feedback",
    ],
    href: "/connect",
    cta: "Open Connect",
    icon: Megaphone,
  },
  {
    id: "insights",
    title: "Insights",
    subtitle: "Workforce Analytics & Trends",
    description:
      "Explore visual charts for attendance trends, branch performance, training completion, and operational health.",
    highlights: [
      "Interactive charts across attendance and operations",
      "Branch-level comparisons and KPIs",
      "Data-backed visibility for leadership",
    ],
    href: "/insights",
    cta: "Open Insights",
    icon: BarChart3,
  },
  {
    id: "automations",
    title: "Automations",
    subtitle: "Smart Operational Workflows",
    description:
      "Automate repetitive operational checks, notifications, and cleanup tasks so your team focuses on high-value work.",
    highlights: [
      "Configure rule-based operational triggers",
      "Reduce manual follow-ups across shifts and leave",
    ],
    href: "/automations",
    cta: "Open Automations",
    icon: Workflow,
  },
  {
    id: "settings",
    title: "Workspace Settings",
    subtitle: "Members, Branches & Audit Logs",
    description:
      "Control member roles, branch-level access permissions, and review detailed audit logs of workspace activity.",
    highlights: [
      "Assign branch access per member",
      "Inspect security and operational audit logs",
      "Manage workspace configuration",
    ],
    href: "/settings",
    cta: "Open Settings",
    icon: Settings,
  },
  {
    id: "ora",
    title: `Meet ${brand.assistant} — Your AI Assistant`,
    subtitle: "Ask Questions About Live Company Data",
    description: `Click "Ask ${brand.assistant}" in the top bar anytime to ask about today's attendance, late arrivals, pending leaves, or branch performance.`,
    highlights: [
      "Grounded in your live workspace snapshot",
      "Powered by OpenRouter / Claude with built-in fallback",
      "Gives practical answers with one-click module actions",
    ],
    icon: Sparkles,
  },
];

export function AppTour({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") setStepIndex((i) => Math.min(TOUR_STEPS.length - 1, i + 1));
      if (e.key === "ArrowLeft") setStepIndex((i) => Math.max(0, i - 1));
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const step = TOUR_STEPS[stepIndex];
  const Icon = step.icon;
  const progress = Math.round(((stepIndex + 1) / TOUR_STEPS.length) * 100);
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === TOUR_STEPS.length - 1;

  const handleFinish = () => {
    try {
      localStorage.setItem("opsora_tour_seen", "1");
    } catch {
      // ignore storage errors
    }
    setStepIndex(0);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/75 p-4 backdrop-blur-sm">
      <div className="glass-strong relative w-full max-w-xl rounded-3xl border border-white/15 p-6 shadow-2xl">
        <div className="flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2 rounded-full border border-gold-400/30 bg-gold-400/10 px-3 py-1 text-xs font-medium text-gold-300">
            <Compass size={13} /> App Tour · Step {stepIndex + 1} of {TOUR_STEPS.length}
          </span>
          <button
            onClick={handleFinish}
            className="grid size-9 place-items-center rounded-full text-slate-300 transition hover:bg-white/10 hover:text-white"
            aria-label="Close tour"
          >
            <X size={18} />
          </button>
        </div>

        <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-gradient-to-r from-gold-400 to-amber-300 transition-all duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>

        <div className="mt-6 flex items-start gap-4">
          <div className="grid size-12 shrink-0 place-items-center rounded-2xl border border-gold-400/30 bg-gold-400/15 text-gold-300">
            <Icon size={22} />
          </div>
          <div>
            <h2 className="text-xl font-semibold text-white">{step.title}</h2>
            <p className="text-sm text-gold-300/90">{step.subtitle}</p>
          </div>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-slate-200">{step.description}</p>

        <ul className="mt-4 space-y-2 rounded-2xl border border-white/10 bg-white/5 p-4">
          {step.highlights.map((item) => (
            <li key={item} className="flex items-start gap-2.5 text-sm text-slate-200">
              <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-gold-400" />
              <span>{item}</span>
            </li>
          ))}
        </ul>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Button
              variant="glass"
              onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
              disabled={isFirst}
              className="h-10 px-4"
            >
              <ChevronLeft size={16} /> Back
            </Button>
            {step.href && (
              <Link
                href={step.href}
                onClick={handleFinish}
                className="inline-flex h-10 items-center rounded-full border border-white/15 bg-white/5 px-4 text-sm font-medium text-slate-200 transition hover:bg-white/10 hover:text-white"
              >
                {step.cta ?? "Open"}
              </Link>
            )}
          </div>

          {isLast ? (
            <Button variant="gold" onClick={handleFinish} className="h-10 px-5">
              Finish Tour
            </Button>
          ) : (
            <Button
              variant="gold"
              onClick={() => setStepIndex((i) => Math.min(TOUR_STEPS.length - 1, i + 1))}
              className="h-10 px-5"
            >
              Next <ChevronRight size={16} />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
