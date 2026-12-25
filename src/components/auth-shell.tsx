import { BarChart3, Building2, LockKeyhole, Moon, ShieldCheck, Sun } from "lucide-react";
import type { ReactNode } from "react";

import { useTheme } from "@/components/theme-provider";
import { Button } from "@/components/ui/button";

const HIGHLIGHTS = [
  {
    icon: ShieldCheck,
    title: "Role-based access",
    description: "Every report is scoped to your assigned company, business unit, and role.",
  },
  {
    icon: LockKeyhole,
    title: "App-owns-data Power BI",
    description: "Short-lived embed tokens keep sensitive dashboards secured on the server.",
  },
  {
    icon: Building2,
    title: "Multi-company workspace",
    description: "Switch between organisations, pin favourites, and jump across pages fast.",
  },
] as const;

export function AuthShell({ subtitle, children }: { subtitle: string; children: ReactNode }) {
  const { resolvedTheme, toggleTheme } = useTheme();

  return (
    <div className="relative grid min-h-[100dvh] w-full bg-background lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      {/* Branded visual panel (desktop) */}
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-zinc-950 via-zinc-900 to-red-950 p-10 text-zinc-50 lg:flex xl:p-14">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_15%,oklch(0.565_0.225_26/0.35),transparent_48%),radial-gradient(circle_at_85%_85%,oklch(0.565_0.225_26/0.22),transparent_42%)]"
        />
        <div className="relative flex items-center gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
            <BarChart3 className="size-5" />
          </div>
          <div className="leading-tight">
            <p className="text-base font-semibold tracking-tight text-white">
              Enterprise Reporting Portal
            </p>
            <p className="text-xs text-zinc-300/80">Brindavan Beverages Pvt Ltd.</p>
          </div>
        </div>

        <div className="relative my-auto max-w-lg py-10">
          <p className="text-xs font-medium uppercase tracking-[0.18em] text-red-300/90">
            Centralised Analytics
          </p>
          <h2 className="mt-3 text-3xl font-semibold leading-tight tracking-tight text-white xl:text-4xl">
            Every Power BI report your team needs, in one secure workspace.
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-zinc-300/90">
            Open live operational, financial, and executive dashboards without juggling workspaces
            or separate Power BI licences.
          </p>

          <ul className="mt-8 space-y-4">
            {HIGHLIGHTS.map((item) => (
              <li key={item.title} className="flex items-start gap-3">
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-red-200">
                  <item.icon className="size-4" />
                </span>
                <div>
                  <p className="text-sm font-medium text-white">{item.title}</p>
                  <p className="text-xs leading-relaxed text-zinc-300/80">{item.description}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-zinc-400">
          Invite-only portal · Access managed by your administrator
        </p>
      </aside>

      {/* Form column */}
      <div className="relative flex min-h-[100dvh] flex-col items-center justify-center bg-muted/25 px-4 py-10 pb-[max(2rem,env(safe-area-inset-bottom))] sm:px-8">
        <Button
          variant="ghost"
          size="icon"
          className="absolute right-3 top-3 size-10 rounded-full text-muted-foreground hover:text-foreground sm:right-5 sm:top-5 md:size-9 md:rounded-md"
          aria-label={resolvedTheme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          title={resolvedTheme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          onClick={toggleTheme}
        >
          {resolvedTheme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
        </Button>

        <div className="w-full max-w-md rounded-2xl border bg-card p-5 shadow-(--shadow-card) sm:p-8">
          <div className="flex items-center gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground lg:hidden">
              <BarChart3 className="size-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg font-semibold tracking-tight text-foreground lg:text-xl">
                Enterprise Reporting Portal
              </h1>
              <p className="text-xs text-muted-foreground">{subtitle}</p>
            </div>
          </div>

          {children}
        </div>
      </div>
    </div>
  );
}
