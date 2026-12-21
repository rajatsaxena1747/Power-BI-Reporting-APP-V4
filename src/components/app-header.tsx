import { Link, useNavigate } from "@tanstack/react-router";
import { Building2, ChevronDown, LogOut, Network, Settings } from "lucide-react";
import { toast } from "sonner";

import { usePortal } from "@/components/portal-provider";
import { ReportSearch } from "@/components/report-search";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { ALL_BUSINESS_UNITS } from "@/lib/portal-data";

export function AppHeader() {
  const p = usePortal();
  const navigate = useNavigate();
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

  const handleSignOut = async () => {
    try {
      await p.signOut();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not complete sign out.");
    }
    void navigate({ to: "/login", replace: true });
  };

  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b bg-background px-3 md:px-5">
      <SidebarTrigger aria-label="Toggle sidebar" />
      <div className="flex min-w-0 flex-1 items-center gap-2">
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
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" className="h-10 gap-2 px-2" aria-label="Account menu">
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
          <DropdownMenuLabel className="space-y-1">
            <p className="truncate text-sm font-semibold text-foreground">{p.currentUserName}</p>
            <p className="truncate text-xs font-normal text-muted-foreground">
              {p.currentUserEmail}
            </p>
            {p.currentRole ? (
              <Badge variant="secondary" className="mt-1 font-normal">
                {p.currentRole}
              </Badge>
            ) : null}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link to="/settings">
              <Settings className="size-4" />
              Settings
            </Link>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={() => void handleSignOut()}
            className="text-destructive focus:text-destructive"
          >
            <LogOut className="size-4" />
            Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}
