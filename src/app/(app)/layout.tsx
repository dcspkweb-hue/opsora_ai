import { Suspense } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { UserChip, UserChipSkeleton } from "@/components/layout/UserChip";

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
