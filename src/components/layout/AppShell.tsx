"use client";

import { useState, type ReactNode, Suspense } from "react";
import { Bell, Compass, Menu, Sparkles } from "lucide-react";
import { brand } from "@/config/brand";
import { OraPanel } from "@/components/ai/OraPanel";
import { AppTour } from "@/components/tour/AppTour";
import { Button } from "@/components/ui/primitives";
import { ToastProvider } from "@/components/ui/kit";
import { Sidebar } from "./Sidebar";
import { CommandSearch } from "./CommandSearch";

/** Glass app frame: sidebar · top bar (search, alerts, user) · page · Ora drawer. */
export function AppShell({ children, user }: { children: ReactNode; user: ReactNode }) {
  const [menu, setMenu] = useState(false);
  const [ora, setOra] = useState(false);
  const [tour, setTour] = useState(false);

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
              <Button variant="glass" onClick={() => setTour(true)} className="h-11 px-4">
                <Compass size={16} /> <span className="hidden sm:inline">App Tour</span>
              </Button>
              <Button variant="gold" onClick={() => setOra(true)} className="h-11 px-5">
                <Sparkles size={16} /> <span className="hidden sm:inline">Ask {brand.assistant}</span>
              </Button>
              <button className="glass-strong relative grid size-11 place-items-center rounded-full" aria-label="Notifications">
                <Bell size={17} />
                <span className="absolute right-2.5 top-2.5 size-2 rounded-full bg-gold-400 ring-2 ring-navy-900" />
              </button>
              {user}
            </div>
          </header>
          <main className="px-3 pb-8 pt-5 sm:px-5 lg:px-6">{children}</main>
        </div>

        <OraPanel open={ora} onClose={() => setOra(false)} />
        <AppTour open={tour} onClose={() => setTour(false)} onAskOra={() => setOra(true)} />
      </div>
    </ToastProvider>
  );
}
