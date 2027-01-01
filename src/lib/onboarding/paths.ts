/**
 * First-login onboarding routes (S9; ADR-0021, ADR-0022, ADR-0013). Every role accepts
 * the current terms and data policy; athletes then answer about their photos and videos
 * (ADR-0040), complete their personal data, choose
 * their plan (S2) and can turn on the notices of the phone (ADR-0039).
 */

export const ONBOARDING_PATH = "/bienvenida";
export const ONBOARDING_TERMS_PATH = "/bienvenida/terminos";
/** After her first login: the new main guardian that the academy asked for accepts (L102). */
export const ONBOARDING_GUARDIAN_PATH = "/bienvenida/acudiente";
export const ONBOARDING_IMAGE_PATH = "/bienvenida/fotos-y-videos";
export const ONBOARDING_DATA_PATH = "/bienvenida/datos";
export const ONBOARDING_PLAN_PATH = "/bienvenida/plan";
/** Last one and optional: nobody is held here. */
export const ONBOARDING_NOTICES_PATH = "/bienvenida/avisos";

export function isOnboardingPath(pathname: string): boolean {
  return pathname === ONBOARDING_PATH || pathname.startsWith(`${ONBOARDING_PATH}/`);
}
