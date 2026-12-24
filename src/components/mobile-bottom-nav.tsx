import { Link, useRouterState } from "@tanstack/react-router";
import { Clock, FileBarChart, Home, Menu, Star } from "lucide-react";

import { useSidebar } from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";

const MORE_PREFIXES = ["/companies", "/business-units", "/sales-dashboard", "/admin", "/settings"];

/**
 * Fixed bottom tab bar for smartphone viewports (`< md`).
 * Keeps total sticky chrome compact (header 52px + bottom nav 60px ≈ 112px).
 */
export function MobileBottomNav() {
  const { openMobile, setOpenMobile } = useSidebar();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  const items = [
    { label: "Home", to: "/" as const, icon: Home, active: pathname === "/" },
    {
      label: "Reports",
      to: "/reports" as const,
      icon: FileBarChart,
      active: pathname.startsWith("/reports"),
    },
    {
      label: "Saved",
      to: "/favourites" as const,
      icon: Star,
      active: pathname.startsWith("/favourites"),
    },
    {
      label: "Recent",
      to: "/recent" as const,
      icon: Clock,
      active: pathname.startsWith("/recent"),
    },
  ];

  const moreActive = openMobile || MORE_PREFIXES.some((prefix) => pathname.startsWith(prefix));

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <div className="grid h-[60px] grid-cols-5 items-stretch">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.to}
              to={item.to}
              aria-current={item.active ? "page" : undefined}
              className={cn(
                "relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-medium tracking-tight transition-colors duration-150 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                item.active
                  ? "text-primary"
                  : "text-muted-foreground hover:text-foreground active:text-foreground",
              )}
            >
              {item.active ? (
                <span
                  aria-hidden="true"
                  className="absolute top-0 h-0.5 w-8 rounded-b-full bg-primary"
                />
              ) : null}
              <Icon className="size-[21px]" strokeWidth={item.active ? 2.25 : 1.75} />
              <span className="whitespace-nowrap leading-none">{item.label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setOpenMobile(true)}
          aria-expanded={openMobile}
          aria-label="Open navigation menu"
          className={cn(
            "relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-medium tracking-tight transition-colors duration-150 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
            moreActive
              ? "text-primary"
              : "text-muted-foreground hover:text-foreground active:text-foreground",
          )}
        >
          {moreActive ? (
            <span
              aria-hidden="true"
              className="absolute top-0 h-0.5 w-8 rounded-b-full bg-primary"
            />
          ) : null}
          <Menu className="size-[21px]" strokeWidth={moreActive ? 2.25 : 1.75} />
          <span className="whitespace-nowrap leading-none">More</span>
        </button>
      </div>
    </nav>
  );
}
