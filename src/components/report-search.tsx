import { useNavigate } from "@tanstack/react-router";
import {
  Building2,
  Clock,
  FileBarChart,
  Home,
  Network,
  Search,
  Settings,
  Star,
} from "lucide-react";
import { useEffect, useState } from "react";

import { usePortal } from "@/components/portal-provider";
import { Button } from "@/components/ui/button";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { categoryTone, reportIcon } from "@/lib/category-icons";
import { cn } from "@/lib/utils";

const QUICK_PAGES = [
  { label: "Home", to: "/", icon: Home, keywords: ["dashboard", "overview"] },
  { label: "All Reports", to: "/reports", icon: FileBarChart, keywords: ["catalog", "browse"] },
  { label: "Favourites", to: "/favourites", icon: Star, keywords: ["starred", "pinned"] },
  { label: "Recently Viewed", to: "/recent", icon: Clock, keywords: ["history"] },
  { label: "Companies", to: "/companies", icon: Building2, keywords: ["organizations"] },
  { label: "Business Units", to: "/business-units", icon: Network, keywords: ["divisions"] },
  {
    label: "Settings",
    to: "/settings",
    icon: Settings,
    keywords: ["preferences", "theme", "dark"],
  },
] as const;

/** Header quick search & command palette: jump to reports, pages, or switch companies. */
export function ReportSearch() {
  const p = usePortal();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [shortcutLabel, setShortcutLabel] = useState("Ctrl K");

  useEffect(() => {
    if (typeof navigator !== "undefined" && /Mac|iPhone|iPad|iPod/i.test(navigator.platform)) {
      setShortcutLabel("⌘K");
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const groups = p.categories
    .map((c) => ({ ...c, reports: p.accessibleReports.filter((r) => r.categoryId === c.id) }))
    .filter((c) => c.reports.length);

  return (
    <>
      <Button
        variant="ghost"
        className="size-10 shrink-0 rounded-full p-0 text-muted-foreground md:h-9 md:w-auto md:rounded-md md:border md:bg-background md:px-2.5 lg:w-56 lg:justify-start"
        aria-label="Find a report"
        onClick={() => setOpen(true)}
      >
        <Search className="size-4.5 md:size-4" />
        <span className="hidden lg:inline">Quick jump…</span>
        <kbd className="ml-auto hidden rounded border bg-muted px-1.5 text-[10px] font-medium lg:inline">
          {shortcutLabel}
        </kbd>
      </Button>
      <CommandDialog open={open} onOpenChange={setOpen}>
        <DialogTitle className="sr-only">Quick jump</DialogTitle>
        <DialogDescription className="sr-only">
          Search reports, jump to a page, or switch company.
        </DialogDescription>
        <CommandInput
          placeholder="Search reports, pages, or companies…"
          className="text-base md:text-sm"
        />
        <CommandList className="max-h-[65dvh] md:max-h-[380px]">
          <CommandEmpty>No matching reports or pages found.</CommandEmpty>
          {groups.map((c) => {
            const tone = categoryTone(c.id);
            return (
              <CommandGroup key={c.id} heading={c.name}>
                {c.reports.map((r) => {
                  const Icon = reportIcon(r);
                  return (
                    <CommandItem
                      key={r.id}
                      value={`${r.name} ${r.id}`}
                      keywords={[c.name, r.description, p.companyName(r.companyId)]}
                      className="min-h-[44px] py-2.5 md:min-h-[36px] md:py-1.5"
                      onSelect={() => {
                        setOpen(false);
                        void navigate({ to: "/reports/$reportId", params: { reportId: r.id } });
                      }}
                    >
                      <span
                        className={cn(
                          "flex size-6 shrink-0 items-center justify-center rounded-md",
                          tone.badge,
                        )}
                      >
                        <Icon className="size-3.5" />
                      </span>
                      <span className="truncate">{r.name}</span>
                      <span className="ml-auto hidden truncate text-xs text-muted-foreground sm:inline">
                        {p.companyName(r.companyId)}
                      </span>
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            );
          })}

          <CommandSeparator />
          <CommandGroup heading="Pages">
            {QUICK_PAGES.map((page) => (
              <CommandItem
                key={page.to}
                value={`page ${page.label}`}
                keywords={[...page.keywords]}
                className="min-h-[42px] md:min-h-[34px]"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: page.to });
                }}
              >
                <page.icon className="size-4 text-muted-foreground" />
                <span>{page.label}</span>
              </CommandItem>
            ))}
          </CommandGroup>

          {p.companies.length > 1 ? (
            <>
              <CommandSeparator />
              <CommandGroup heading="Switch company">
                {p.companies.map((c) => {
                  const active = c.id === p.selectedCompanyId;
                  return (
                    <CommandItem
                      key={c.id}
                      value={`company ${c.name}`}
                      keywords={["switch", "organization"]}
                      className="min-h-[42px] md:min-h-[34px]"
                      onSelect={() => {
                        p.selectCompany(c.id);
                        setOpen(false);
                      }}
                    >
                      <Building2 className="size-4 text-muted-foreground" />
                      <span className="truncate">{c.name}</span>
                      {active ? (
                        <span className="ml-auto text-xs font-medium text-primary">Selected</span>
                      ) : null}
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            </>
          ) : null}
        </CommandList>
      </CommandDialog>
    </>
  );
}
