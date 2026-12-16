import type { Metadata } from "next";
import { Suspense } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { UserChip, UserChipSkeleton } from "@/components/layout/UserChip";

/** Private app: never indexed, even if a URL leaks. robots.txt also keeps crawlers out. */
export const metadata: Metadata = {
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
};

/** Signed-in area. `src/proxy.ts` redirects visitors without a session to /login. */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppShell
      user={
        <Suspense fallback={<UserChipSkeleton />}>
          <UserChip />
        </Suspense>
      }
    >
      {children}
    </AppShell>
  );
}
