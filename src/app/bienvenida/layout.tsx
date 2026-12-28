import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Primer ingreso",
  robots: { index: false },
};

/**
 * First-login onboarding (S9): terms and data consent for every role, then the
 * athlete's personal data. Protected by `src/proxy.ts` (session + onboarding gate) and
 * re-checked by each page close to the data.
 */
export default function OnboardingLayout({ children }: { children: React.ReactNode }) {
  return children;
}
