import type { Metadata } from "next";

/** Sign-in, registration and account-recovery pages are never shown in search results. */
export const metadata: Metadata = {
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
};

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return children;
}
