import { siteName } from "@/lib/site";

export function SiteFooter() {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto w-full max-w-5xl px-4 py-6 text-sm text-muted-foreground">
        <p>{siteName} · Academia deportiva en Colombia</p>
      </div>
    </footer>
  );
}
