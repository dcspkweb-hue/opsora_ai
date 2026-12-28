"use client";

import { useEffect, useState, type ReactNode, Suspense } from "react";
import { ASK_ORA_EVENT } from "@/lib/ask-ora";
import { Compass, Menu, Sparkles } from "lucide-react";
import { brand } from "@/config/brand";
import { OraPanel } from "@/components/ai/OraPanel";
import { AppTour } from "@/components/tour/AppTour";
import { Button } from "@/components/ui/primitives";
import { ToastProvider } from "@/components/ui/kit";
import { Sidebar } from "./Sidebar";
import { CommandSearch } from "./CommandSearch";
import { NotificationBell } from "./NotificationBell";
import { FeatureFlagsProvider, useFeatureFlags } from "./FeatureFlags";
import { ClockButton, WhatsAppButton } from "./HeaderActions";

/** Every role can ask Ora (it only sees what that role may see) while the company has it switched on. */
function useCanAskOra() {
  const { isOn, role } = useFeatureFlags();
  return role !== null && isOn("ora");
}

function AskOraButton({ onClick }: { onClick: () => void }) {
  if (!useCanAskOra()) return null;
  return (
    <Button variant="gold" onClick={onClick} className="h-11 px-5">
      <Sparkles size={16} /> <span className="hidden sm:inline">Ask {brand.assistant}</span>
    </Button>
  );
}

/** Glass app frame: sidebar · top bar (search, alerts, user) · page · Ora drawer. */
export function AppShell({ children, user }: { children: ReactNode; user: ReactNode }) {
  return (
    <FeatureFlagsProvider>
      <Shell user={user}>{children}</Shell>
    </FeatureFlagsProvider>
  );
}

function Shell({ children, user }: { children: ReactNode; user: ReactNode }) {
  const canAskOra = useCanAskOra();
  const [menu, setMenu] = useState(false);
  const [ora, setOra] = useState(false);
  const [tour, setTour] = useState(false);
  useEffect(() => {
    const open = () => setOra(true);
    window.addEventListener(ASK_ORA_EVENT, open);
    return () => window.removeEventListener(ASK_ORA_EVENT, open);
  }, []);

  return (
    <ToastProvider>
      <div className="min-h-dvh">
        {/* <Sidebar open={menu} onNavigate={() => setMenu(false)} /> */}
        <Suspense fallback={null}>
          <Sidebar open={menu} onNavigate={() => setMenu(false)} />
        </Suspense>
        {menu && <div className="fixed inset-0 z-30 bg-navy-950/50 lg:hidden" onClick={() => setMenu(false)} />}

        <div className="lg:pl-[264px]">
          <header className="sticky top-0 z-20 flex items-center gap-3 px-3 pt-3 sm:px-5 lg:px-6">
            <button className="glass-strong grid size-11 place-items-center rounded-full lg:hidden" onClick={() => setMenu(true)} aria-label="Open menu">
              <Menu size={18} />
            </button>
            <CommandSearch />
            <div className="ml-auto flex items-center gap-2">
              <ClockButton />
              <WhatsAppButton />
              <div className="hidden sm:block">
                <Button variant="glass" onClick={() => setTour(true)} className="h-11 px-4">
                  <Compass size={16} /> App Tour
                </Button>
              </div>
              <AskOraButton onClick={() => setOra(true)} />
              <NotificationBell />
              {user}
            </div>
          </header>
          <main className="px-3 pb-8 pt-5 sm:px-5 lg:px-6">{children}</main>
        </div>

        {canAskOra && <OraPanel open={ora} onClose={() => setOra(false)} />}
        <AppTour open={tour} onClose={() => setTour(false)} onAskOra={canAskOra ? () => setOra(true) : undefined} />
      </div>
    </ToastProvider>
  );
}
