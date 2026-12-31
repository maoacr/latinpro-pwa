import { ProfileNotFound } from "@/components/admin/athletes/profile-not-found";
import { ROLE_HOME } from "@/lib/auth/roles";

/** Not one of her athletes, or nobody: the same "Sistema · 404" card, so it tells nothing. */
export default function CoachAthleteNotFound() {
  return <ProfileNotFound homeHref={ROLE_HOME.coach} />;
}
