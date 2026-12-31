"use client";

import { FieldGrid } from "@/components/forms/field";
import { NAME_PARTS, NameFields, type NamePart } from "@/components/forms/name-fields";
import { ClubField, PhoneField, RegisteredNameFields } from "@/components/onboarding/data-fields";
import { ACCOUNT_PATH } from "@/lib/accounts/account-paths";
import { type AccountResult, type StaffRole, type StaffValues, parseStaff } from "@/lib/accounts/account-schema";
import { DOC_TYPE_NAME, type DocType } from "@/lib/accounts/doc-types";
import type { PersonName } from "@/lib/people/full-name";

import { AccountForm } from "./account-form";
import { STAFF_TITLE } from "./words";

/*
 * "Datos personales" of a coach and an admin (ADR-0035): the academy keeps the names of a coach,
 * who only fills in the ones that are missing; an admin corrects her own.
 */

export const PHONE_HINT = "Solo lo ven tú y la administración.";

const OWN_NAME = Object.fromEntries(NAME_PARTS.map((part) => [part, part])) as { [P in NamePart]: P };

export function StaffForm({
  role,
  names,
  docType,
  docNumber,
  phone,
  saveAction,
}: {
  role: StaffRole;
  names: PersonName;
  docType: DocType;
  docNumber: string;
  phone: string | null;
  saveAction: (values: StaffValues) => Promise<AccountResult>;
}) {
  const initial: StaffValues = {
    firstName: names.firstName,
    secondName: names.secondName ?? "",
    firstSurname: names.firstSurname,
    secondSurname: names.secondSurname ?? "",
    phone: phone ?? "",
  };
  return (
    <AccountForm
      title={STAFF_TITLE}
      initial={initial}
      parse={parseStaff}
      saveAction={saveAction}
      backHref={ACCOUNT_PATH[role]}
    >
      {(form) => (
        <FieldGrid>
          {role === "admin" ? (
            <NameFields {...form} keys={OWN_NAME} />
          ) : (
            <RegisteredNameFields names={names} form={form} />
          )}
          <ClubField id={form.idOf("docType")} label="Tipo de documento" value={DOC_TYPE_NAME[docType]} />
          <ClubField id={form.idOf("docNumber")} label="N.º de documento" value={docNumber} />
          <PhoneField name="phone" form={form} hint={PHONE_HINT} />
        </FieldGrid>
      )}
    </AccountForm>
  );
}
