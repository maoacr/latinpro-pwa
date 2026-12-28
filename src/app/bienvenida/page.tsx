import { redirect } from "next/navigation";

import { ONBOARDING_TERMS_PATH } from "@/lib/onboarding/paths";

/** /bienvenida: the proxy sends the user to her pending step; the terms page forwards. */
export default function OnboardingIndex() {
  redirect(ONBOARDING_TERMS_PATH);
}
