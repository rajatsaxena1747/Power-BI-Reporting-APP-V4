import { Link, useNavigate } from "@tanstack/react-router";
import {
  BarChart3,
  Building2,
  ChevronDown,
  LogOut,
  Moon,
  Network,
  Settings,
  SlidersHorizontal,
  Sun,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { usePortal } from "@/components/portal-provider";
import { ReportSearch } from "@/components/report-search";
import { useTheme } from "@/components/theme-provider";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { ALL_BUSINESS_UNITS } from "@/lib/portal-data";

export function AppHeader() {
  const p = usePortal();
  const { resolvedTheme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [scopeOpen, setScopeOpen] = useState(false);

  const units = p.businessUnits.filter((b) => b.companyId === p.selectedCompanyId);
  const initials =
    p.currentUserName
      .split(/\s+/)
      .map((w) => w.charAt(0))
      .join("")
      .slice(0, 2)
      .toUpperCase() || "U";

  const allowAllUnits =
    p.isSuperAdmin || (p.currentUser?.businessUnitIds.length ?? 0) === 0 || units.length > 1;

  const activeCompanyLabel = p.companyName(p.selectedCompanyId) || "Select company";
  const activeUnitLabel = p.businessUnitName(p.selectedBusinessUnitId) || "All business units";

  const handleSignOut = async () => {
    try {
      await p.signOut();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not complete sign out.");
    }
    void navigate({ to: "/login", replace: true });
  };

  return (
    <header className="sticky top-0 z-30 flex min-h-13 items-center gap-1.5 border-b bg-background/95 px-2 pt-[env(safe-area-inset-top)] backdrop-blur-md md:h-14 md:gap-2 md:px-5">
      <SidebarTrigger aria-label="Toggle sidebar" className="size-10 shrink-0 md:size-8" />

      {/* Mobile: clean brand mark + tappable workspace scope trigger that opens a bottom sheet */}
      <div className="flex min-w-0 flex-1 items-center gap-2 md:hidden">
        <Link
          to="/"
          className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground"
          aria-label="Reporting Portal Home"
        >
          <BarChart3 className="size-4" />
        </Link>

        <Sheet open={scopeOpen} onOpenChange={setScopeOpen}>
          <SheetTrigger asChild>
            <button
              type="button"
              aria-label="Switch company and business unit"
              className="flex min-h-[40px] min-w-0 flex-1 flex-col items-start justify-center rounded-lg px-1.5 py-0.5 text-left transition-colors hover:bg-muted active:bg-muted focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="flex w-full items-center gap-1">
                <span className="truncate text-[13px] font-semibold leading-tight text-foreground">
                  {activeCompanyLabel}
                </span>
                <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
              </span>
              <span className="w-full truncate text-[11px] leading-tight text-muted-foreground">
                {activeUnitLabel}
              </span>
            </button>
          </SheetTrigger>
          <SheetContent
            side="bottom"
            className="rounded-t-2xl px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-3"
          >
            <div
              aria-hidden="true"
              className="mx-auto mb-3 h-1 w-10 rounded-full bg-muted-foreground/25"
            />
            <SheetHeader className="text-left">
              <SheetTitle className="flex items-center gap-2 text-base">
                <SlidersHorizontal className="size-4 text-primary" />
                Workspace context
              </SheetTitle>
              <SheetDescription>
                Choose the company and business unit whose reports you want to browse.
              </SheetDescription>
            </SheetHeader>
            <div className="mt-5 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="mobile-scope-company" className="flex items-center gap-1.5">
                  <Building2 className="size-3.5 text-primary" />
                  Company
                </Label>
                <Select
                  value={p.selectedCompanyId}
                  onValueChange={p.selectCompany}
                  disabled={p.companies.length === 0}
                >
                  <SelectTrigger id="mobile-scope-company" className="h-11 w-full text-sm">
                    <SelectValue placeholder="No company assigned" />
                  </SelectTrigger>
                  <SelectContent>
                    {p.companies.map((c) => (
                      <SelectItem key={c.id} value={c.id} className="min-h-[42px]">
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="mobile-scope-bu" className="flex items-center gap-1.5">
                  <Network className="size-3.5 text-primary" />
                  Business unit
                </Label>
                <Select
                  value={p.selectedBusinessUnitId}
                  onValueChange={p.selectBusinessUnit}
                  disabled={units.length === 0 && !allowAllUnits}
                >
                  <SelectTrigger id="mobile-scope-bu" className="h-11 w-full text-sm">
                    <SelectValue placeholder="Business unit" />
                  </SelectTrigger>
                  <SelectContent>
                    {allowAllUnits ? (
                      <SelectItem value={ALL_BUSINESS_UNITS} className="min-h-[42px]">
                        All business units
                      </SelectItem>
                    ) : null}
                    {units.map((b) => (
                      <SelectItem key={b.id} value={b.id} className="min-h-[42px]">
                        {b.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button className="h-11 w-full" onClick={() => setScopeOpen(false)}>
                Done
              </Button>
            </div>
          </SheetContent>
        </Sheet>
      </div>

      {/* Desktop: inline Company & Business Unit selectors */}
      <div className="hidden min-w-0 flex-1 items-center gap-2 md:flex">
        <Select
          value={p.selectedCompanyId}
          onValueChange={p.selectCompany}
          disabled={p.companies.length === 0}
        >
          <SelectTrigger aria-label="Company" className="h-9 min-w-0 max-w-[280px] gap-2">
            <Building2 className="size-4 shrink-0 text-primary" />
            <span className="truncate">
              <SelectValue placeholder="No company assigned" />
            </span>
          </SelectTrigger>
          <SelectContent>
            {p.companies.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={p.selectedBusinessUnitId}
          onValueChange={p.selectBusinessUnit}
          disabled={units.length === 0 && !allowAllUnits}
        >
          <SelectTrigger
            aria-label="Business unit"
            className="h-9 w-auto min-w-0 max-w-[200px] gap-2"
          >
            <Network className="size-4 shrink-0 text-primary" />
            <span className="truncate">
              <SelectValue placeholder="Business unit" />
            </span>
          </SelectTrigger>
          <SelectContent>
            {allowAllUnits ? (
              <SelectItem value={ALL_BUSINESS_UNITS}>All business units</SelectItem>
            ) : null}
            {units.map((b) => (
              <SelectItem key={b.id} value={b.id}>
                {b.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <ReportSearch />

      <Button
        variant="ghost"
        size="icon"
        className="size-10 shrink-0 rounded-full text-muted-foreground hover:text-foreground md:size-9 md:rounded-md"
        aria-label={resolvedTheme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
        title={resolvedTheme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
        onClick={toggleTheme}
      >
        {resolvedTheme === "dark" ? (
          <Sun className="size-4.5 md:size-4" />
        ) : (
          <Moon className="size-4.5 md:size-4" />
        )}
      </Button>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            className="size-10 shrink-0 rounded-full p-0 md:h-10 md:w-auto md:gap-2 md:rounded-md md:px-2"
            aria-label="Account menu"
          >
            <Avatar className="size-8">
              <AvatarFallback className="bg-primary text-xs font-semibold text-primary-foreground">
                {initials}
              </AvatarFallback>
            </Avatar>
            <span className="hidden text-left leading-tight lg:block">
              <span className="block max-w-[160px] truncate text-sm font-medium">
                {p.currentUserName}
              </span>
              <span className="block max-w-[160px] truncate text-xs text-muted-foreground">
                {p.currentUserEmail} · {p.currentRole}
              </span>
            </span>
            <ChevronDown className="hidden size-4 text-muted-foreground lg:block" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-72">
          <DropdownMenuLabel className="space-y-0.5">
            <p className="truncate text-sm font-semibold text-foreground">{p.currentUserName}</p>
            <p className="truncate text-xs font-normal text-muted-foreground">
              {p.currentUserEmail}
            </p>
            {p.currentRole ? (
              <p className="pt-0.5 text-xs font-medium text-primary">{p.currentRole}</p>
            ) : null}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild className="min-h-[40px] md:min-h-[32px]">
            <Link to="/settings">
              <Settings className="size-4" />
              Settings
            </Link>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={() => void handleSignOut()}
            className="min-h-[40px] text-destructive focus:text-destructive md:min-h-[32px]"
          >
            <LogOut className="size-4" />
            Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}
