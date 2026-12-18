"use client";

import { useEffect, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Frosted-glass panel. Like the reference video, each panel first appears as an empty
 * glass "skeleton", then its content fades/unblurs in. `delay` staggers panels (ms).
 */
export function GlassCard({
  title,
  icon,
  action,
  children,
  className,
  bodyClassName,
  delay = 0,
  skeleton,
}: {
  title?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  delay?: number;
  skeleton?: ReactNode;
}) {
  const ready = useReady(delay + 450);
  return (
    <section className={cn("glass group/card relative flex flex-col overflow-hidden rounded-[var(--radius-glass)] p-5 transition-shadow duration-300 animate-reveal before:pointer-events-none before:absolute before:inset-x-6 before:top-0 before:h-px before:bg-gradient-to-r before:from-transparent before:via-gold-400/80 before:to-transparent hover:shadow-[0_24px_50px_-24px_rgba(40,36,95,0.4)]", className)} style={{ animationDelay: `${delay}ms` }}>
      {(title || action) && (
        <header className="mb-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {icon && <span className="glass-strong grid size-8 place-items-center rounded-xl text-gold-700">{icon}</span>}
            {title && <h2 className="text-[15px] font-semibold text-white/90">{title}</h2>}
          </div>
          {action}
        </header>
      )}
      <div className={cn("relative flex-1", bodyClassName)}>
        {ready ? <div className={cn("h-full animate-reveal", bodyClassName)}>{children}</div> : (skeleton ?? <DefaultSkeleton />)}
      </div>
    </section>
  );
}

function DefaultSkeleton() {
  return (
    <div className="space-y-3">
      <div className="skeleton h-4 w-1/3 rounded-full" />
      <div className="skeleton h-24 w-full rounded-2xl" />
      <div className="skeleton h-4 w-2/3 rounded-full" />
    </div>
  );
}

/** true after `ms` — used to stage skeleton → content reveals. */
export function useReady(ms: number) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setReady(true), ms);
    return () => clearTimeout(t);
  }, [ms]);
  return ready;
}
