/**
 * First-login onboarding routes (S9; ADR-0021, ADR-0022). Every role accepts the
 * current terms and data policy; athletes then complete their personal data. Plan
 * selection and app install/notifications are later steps (not built yet).
 */

export const ONBOARDING_PATH = "/bienvenida";
export const ONBOARDING_TERMS_PATH = "/bienvenida/terminos";
export const ONBOARDING_DATA_PATH = "/bienvenida/datos";

export function isOnboardingPath(pathname: string): boolean {
  return pathname === ONBOARDING_PATH || pathname.startsWith(`${ONBOARDING_PATH}/`);
}
