import { redirect } from "next/navigation";

import { removeOwnPhotoAction, saveOwnPhotoAction, saveSectionAction } from "@/app/mi-cuenta/actions";
import { IMAGE_TITLE, STATE_TEXT } from "@/components/image-use/words";
import { CHANGE_TITLE, waitingText } from "@/components/guardians/words";
import { DeviceCard } from "@/components/notices/device-card";
import { ACCOUNT_PATH, athleteSectionPath } from "@/lib/accounts/account-paths";
import { DOC_TYPE_NAME } from "@/lib/accounts/doc-types";
import { type Account, loadAccount } from "@/lib/accounts/my-account";
import { addressPreview } from "@/lib/address/address";
import { formatEffectiveDate } from "@/lib/athletes/level-history";
import { phoneText } from "@/lib/coach-athletes/athletes";
import { type ChecklistItem, progressOf } from "@/lib/documents/document";
import { loadChecklist } from "@/lib/documents/data";
import type { HealthData } from "@/lib/health/health-data";
import { type Injury, injuryDateText } from "@/lib/health/injuries";
import { ANSWER_LABEL, type ImageAnswer, type ImageStatus, permissionPending } from "@/lib/image-use/answer";
import { loadImageStatus } from "@/lib/image-use/data";
import { ATHLETE_IMAGE_PATH } from "@/lib/image-use/paths";
import { loadPendingChange } from "@/lib/guardians/data";
import { ONBOARDING_GUARDIAN_PATH } from "@/lib/onboarding/paths";
import { type DataContext, type SavedGuardian, loadDataContext } from "@/lib/onboarding/personal-data";
import { type DataStep, bogotaToday, isDataStep, stepsFor } from "@/lib/onboarding/schema";
import { contradictsMinorMark } from "@/lib/people/age";
import { fullName } from "@/lib/people/full-name";
import { athleteSession } from "@/lib/plans/session";

import { ClubRow, EditRow, RowsCard } from "./data-rows";
import { DocumentsLink } from "./documents-link";
import { HeaderCard } from "./header-card";
import { SectionForm, type SectionData } from "./section-form";
import { SignInCard } from "./sign-in-card";
import { NO_PHONE, REVIEW_NOTE, SECTION_TITLE } from "./words";

/*
 * "Deportista · movil|tablet|escritorio · mi cuenta" with the overrides of ADR-0036: no email, and
 * her data is hers to edit (ADR-0035), one row for each section of ADR-0022.
 */

export const NO_HEALTH = "Sin completar";
export const MISSING = "Falta completar";
export const SORT_EARLIER = "Dinos si lo que escribiste es una lesión o una condición médica.";

const guardianLine = ({ name, relationship, phone }: SavedGuardian) =>
  [name, relationship, phoneText(phone)].filter(Boolean).join(" · ");

const injuryLine = ({ name, date }: Injury) => `${name} (${injuryDateText(date)})`;

/** Only what she reported. */
function healthLines(health: HealthData): string[] {
  const answers = [
    ["EPS", health.eps],
    ["Tipo de sangre", health.bloodType],
    ["Alergias", health.allergies],
    ["Medicamentos", health.medications],
    ["Lesiones", health.injuries.map(injuryLine).join(", ")],
    ["Condiciones médicas", health.medicalConditions],
    ["Condiciones o lesiones", health.earlierText],
  ];
  const lines = answers.filter(([, answer]) => answer?.trim()).map(([label, answer]) => `${label}: ${answer}`);
  return lines.length ? lines : [NO_HEALTH];
}

/** Everything she keeps up to date, with what is saved now. */
export function AthleteDataCard({
  context,
  nextGuardian,
  today,
}: {
  context: DataContext;
  /** Who has to accept to be her main guardian, when the academy asked for it (L102). */
  nextGuardian: string | null;
  today: string;
}) {
  const { isMinor, profile, values, guardians, emergencyName, health } = context;
  const { birthDate } = values.identidad;
  const { phone, neighborhood, city } = values.contacto;
  const filled = (lines: ReadonlyArray<string | null>) => lines.filter((line): line is string => Boolean(line));
  return (
    <RowsCard label="Tus datos">
      <ClubRow label="Nombre" value={fullName(profile)} />
      <ClubRow label="Documento" value={`${DOC_TYPE_NAME[profile.docType]} · ${profile.docNumber}`} />
      <EditRow
        title={SECTION_TITLE.identidad}
        lines={[birthDate ? `Fecha de nacimiento: ${formatEffectiveDate(birthDate)}` : MISSING]}
        note={contradictsMinorMark(birthDate, isMinor, today) ? REVIEW_NOTE : null}
        href={athleteSectionPath("identidad")}
      />
      <EditRow
        title={SECTION_TITLE.contacto}
        lines={filled([
          phone ? phoneText(phone) : NO_PHONE,
          addressPreview(values.contacto),
          filled([neighborhood, city]).join(", "),
        ])}
        href={athleteSectionPath("contacto")}
      />
      {isMinor ? (
        <EditRow
          title={SECTION_TITLE.acudiente}
          lines={filled([
            guardians.main ? guardianLine(guardians.main) : MISSING,
            guardians.second && guardianLine(guardians.second),
          ])}
          href={athleteSectionPath("acudiente")}
        />
      ) : null}
      {nextGuardian ? (
        <EditRow
          title={CHANGE_TITLE}
          lines={[]}
          note={waitingText(nextGuardian)}
          verb="Abrir"
          href={ONBOARDING_GUARDIAN_PATH}
        />
      ) : null}
      <EditRow
        title={SECTION_TITLE.emergencia}
        lines={[
          filled([emergencyName, values.emergencia.emergencyPhone && phoneText(values.emergencia.emergencyPhone)]).join(
            " · ",
          ) || MISSING,
        ]}
        href={athleteSectionPath("emergencia")}
      />
      <EditRow
        title={SECTION_TITLE.salud}
        lines={healthLines(health)}
        note={health.earlierText ? SORT_EARLIER : null}
        href={athleteSectionPath("salud")}
      />
    </RowsCard>
  );
}

/** What she lets the academy do; the only one is publishing her photos and videos. It is signed in "Documentos" (ADR-0040). */
function PermissionsCard({ image }: { image: ImageAnswer }) {
  const text = STATE_TEXT.athlete[image];
  return (
    <RowsCard label="Permisos">
      <EditRow
        title={IMAGE_TITLE}
        lines={image === "none" ? [] : [ANSWER_LABEL[image], text]}
        note={image === "none" ? text : null}
        href={ATHLETE_IMAGE_PATH}
      />
    </RowsCard>
  );
}

export function AthleteAccountView({
  account,
  context,
  nextGuardian,
  image,
  documents,
  today,
}: {
  account: Account;
  nextGuardian: string | null;
  context: DataContext;
  image: ImageStatus | null;
  documents: readonly ChecklistItem[];
  today: string;
}) {
  return (
    <>
      <HeaderCard
        name={`${account.names.firstName} ${account.names.firstSurname}`}
        lines={account.training}
        initials={account.initials}
        photoUrl={account.photoUrl}
        savePhotoAction={saveOwnPhotoAction}
        removePhotoAction={removeOwnPhotoAction}
      />
      <AthleteDataCard context={context} nextGuardian={nextGuardian} today={today} />
      {image ? <PermissionsCard image={image.answer} /> : null}
      <DocumentsLink audience="athlete" progress={progressOf(documents, permissionPending(image))} />
      <SignInCard username={account.username} />
    </>
  );
}

export async function AthleteAccount() {
  const session = await athleteSession({ redirectAway: true });
  if (!session) return null;
  const { supabase, userId } = session;
  const [account, context, change, image, documents] = await Promise.all([
    loadAccount(supabase, userId),
    loadDataContext(supabase, userId),
    loadPendingChange(supabase, userId),
    loadImageStatus(supabase, userId),
    loadChecklist(supabase, "athlete", userId),
  ]);
  return (
    <>
      <AthleteAccountView
        account={account}
        context={context}
        nextGuardian={change && change.next.name}
        image={image}
        documents={documents}
        today={bogotaToday()}
      />
      <DeviceCard role="athlete" userId={userId} />
    </>
  );
}

function sectionData(
  section: DataStep,
  { values, profile, isMinor, guardians, seen }: DataContext,
  isWaiting: boolean,
): SectionData {
  switch (section) {
    case "identidad":
      return { section, values: values[section], seen: seen[section], profile, isMinor };
    case "contacto":
      return { section, values: values[section], seen: seen[section] };
    case "acudiente":
      return { section, values: values[section], seen: seen[section], main: guardians.main, isWaiting };
    case "emergencia":
      return { section, values: values[section], seen: seen[section] };
    case "salud":
      return { section, values: values[section], seen: seen[section], birthDate: values.identidad.birthDate || null };
  }
}

/** The form of one section; an address that is not one of hers goes back to "Mi cuenta". */
export async function AthleteSection({ params }: { params: Promise<{ seccion: string }> }) {
  const { seccion } = await params;
  const session = await athleteSession({ redirectAway: true });
  if (!session) return null;
  const [context, change] = await Promise.all([
    loadDataContext(session.supabase, session.userId),
    loadPendingChange(session.supabase, session.userId),
  ]);
  if (!isDataStep(seccion) || !stepsFor(context.isMinor).includes(seccion)) redirect(ACCOUNT_PATH.athlete);
  return <SectionForm data={sectionData(seccion, context, change !== null)} saveAction={saveSectionAction} />;
}
