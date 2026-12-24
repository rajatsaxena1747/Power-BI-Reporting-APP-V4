import { useNavigate } from "@tanstack/react-router";
import { Search } from "lucide-react";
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
} from "@/components/ui/command";
import { DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { reportIcon } from "@/lib/category-icons";

/** Header quick search: jump straight to any report the current role may open. */
export function ReportSearch() {
  const p = usePortal();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  useEffect(() => {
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
        <span className="hidden lg:inline">Find a report</span>
        <kbd className="ml-auto hidden rounded border bg-muted px-1.5 text-[10px] font-medium lg:inline">
          Ctrl K
        </kbd>
      </Button>
      <CommandDialog open={open} onOpenChange={setOpen}>
        <DialogTitle className="sr-only">Find a report</DialogTitle>
        <DialogDescription className="sr-only">
          Type a report name and press Enter to open it.
        </DialogDescription>
        <CommandInput placeholder="Type a report name…" className="text-base md:text-sm" />
        <CommandList className="max-h-[60dvh] md:max-h-[340px]">
          <CommandEmpty>No reports found.</CommandEmpty>
          {groups.map((c) => (
            <CommandGroup key={c.id} heading={c.name}>
              {c.reports.map((r) => {
                const Icon = reportIcon(r);
                return (
                  <CommandItem
                    key={r.id}
                    value={`${r.name} ${r.id}`}
                    keywords={[c.name, r.description]}
                    className="min-h-[44px] py-2.5 md:min-h-[36px] md:py-1.5"
                    onSelect={() => {
                      setOpen(false);
                      void navigate({ to: "/reports/$reportId", params: { reportId: r.id } });
                    }}
                  >
                    <Icon className="text-primary" />
                    <span className="truncate">{r.name}</span>
                    <span className="ml-auto hidden truncate text-xs text-muted-foreground sm:inline">
                      {p.companyName(r.companyId)}
                    </span>
                  </CommandItem>
                );
              })}
            </CommandGroup>
          ))}
        </CommandList>
      </CommandDialog>
    </>
  );
}
