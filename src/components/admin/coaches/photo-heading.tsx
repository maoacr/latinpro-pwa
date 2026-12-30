import { optionalTag, rowName } from "@/components/admin/athletes/styles";

/** "Foto de perfil · Opcional", next to the avatar of the coach forms (ADR-0022). */
export function PhotoHeading() {
  return (
    <div className="flex items-center justify-between gap-2">
      <h3 className={rowName}>Foto de perfil</h3>
      <span className={optionalTag}>Opcional</span>
    </div>
  );
}
