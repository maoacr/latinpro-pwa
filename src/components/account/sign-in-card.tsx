import { fieldHint } from "@/components/forms/styles";

import { ClubRow, RowsCard } from "./data-rows";

export const SIGN_IN_NOTE = "Tu usuario y contraseña los gestiona la academia.";

/** "Usuario" and "Contraseña" of "Admin · … · mi cuenta", for the three roles (ADR-0006, ADR-0007). */
export function SignInCard({ username }: { username: string }) {
  return (
    <RowsCard label="Datos de ingreso">
      <ClubRow label="Usuario" value={username} />
      <ClubRow label="Contraseña" value="••••••••••" />
      <li className="py-row">
        <p className={fieldHint}>{SIGN_IN_NOTE}</p>
      </li>
    </RowsCard>
  );
}
