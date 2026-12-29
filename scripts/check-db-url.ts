/**
 * Runs before a remote migration in .github/workflows/db-migrations.yml: stops when
 * SUPABASE_DB_URL is not a Session Pooler URL, and prints the project it points to, so
 * whoever reads the preview can confirm the database. The project ref is public (it is
 * part of NEXT_PUBLIC_SUPABASE_URL); the password is masked in the rest of the log.
 */
import { checkDbUrl } from "./check-db-url-lib";

const check = checkDbUrl(process.env.SUPABASE_DB_URL);

if (!check.ok) {
  console.error(`::error::${check.error}`);
  process.exit(1);
}

console.log(`::add-mask::${check.password}`);
console.log(`Proyecto de Supabase: ${check.projectRef}`);
