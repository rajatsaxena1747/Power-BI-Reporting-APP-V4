import { Link, useRouterState } from "@tanstack/react-router";
import {
  BarChart3,
  Building2,
  Clock,
  FileBarChart,
  Home,
  Network,
  Settings,
  ShieldCheck,
  Star,
  TrendingUp,
} from "lucide-react";

import { usePortal } from "@/components/portal-provider";
import { PWAInstallSidebarItem } from "@/components/pwa-install";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from "@/components/ui/sidebar";

const browse = [
  { title: "Home", to: "/", icon: Home },
  { title: "Companies", to: "/companies", icon: Building2 },
  { title: "Business Units", to: "/business-units", icon: Network },
  { title: "All Reports", to: "/reports", icon: FileBarChart },
  { title: "Sales Dashboard", to: "/sales-dashboard", icon: TrendingUp },
  { title: "Favourites", to: "/favourites", icon: Star },
  { title: "Recently Viewed", to: "/recent", icon: Clock },
] as const;

const manage = [
  { title: "Administration", to: "/admin", icon: ShieldCheck, adminOnly: true },
  { title: "Settings", to: "/settings", icon: Settings, adminOnly: false },
] as const;

export function AppSidebar() {
  const { state, isMobile, setOpenMobile } = useSidebar();
  const { isAdmin, categories, scopedReports, currentUserEmail, currentRole } = usePortal();
  const collapsed = state === "collapsed" && !isMobile;
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const isActive = (to: string) => (to === "/" ? pathname === "/" : pathname.startsWith(to));
  const searchStr = useRouterState({ select: (s) => s.location.searchStr });
  const activeCategory =
    pathname === "/reports" ? (new URLSearchParams(searchStr).get("category") ?? "") : "";
  const close = () => setOpenMobile(false);

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="border-b border-sidebar-border">
        <div className="flex items-center gap-2.5 px-1 py-1.5">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <BarChart3 className="size-4.5" />
          </div>
          {!collapsed && (
            <div className="min-w-0 leading-tight">
              <p className="truncate text-sm font-semibold text-foreground">Reporting Portal</p>
              <p className="truncate text-xs text-muted-foreground">Power BI reports</p>
            </div>
          )}
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Browse</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {browse.map((item) => (
                <SidebarMenuItem key={item.to}>
                  <SidebarMenuButton
                    asChild
                    isActive={isActive(item.to)}
                    tooltip={item.title}
                    className="max-md:h-11 max-md:text-[15px]"
                  >
                    <Link to={item.to} onClick={close}>
                      <item.icon />
                      <span>{item.title}</span>
                    </Link>
                  </SidebarMenuButton>
                  {item.to === "/reports" ? (
                    <SidebarMenuSub aria-label="Report categories">
                      {categories.map((c) => (
                        <SidebarMenuSubItem key={c.id}>
                          <SidebarMenuSubButton
                            asChild
                            isActive={activeCategory === c.id}
                            className="max-md:h-10 max-md:text-sm"
                          >
                            <Link to="/reports" search={{ category: c.id }} onClick={close}>
                              <span className="truncate">{c.name}</span>
                              <span className="ml-auto text-xs tabular-nums text-muted-foreground">
                                {scopedReports.filter((r) => r.categoryId === c.id).length}
                              </span>
                            </Link>
                          </SidebarMenuSubButton>
                        </SidebarMenuSubItem>
                      ))}
                    </SidebarMenuSub>
                  ) : null}
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>Manage</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {manage
                .filter((item) => !item.adminOnly || isAdmin)
                .map((item) => (
                  <SidebarMenuItem key={item.to}>
                    <SidebarMenuButton
                      asChild
                      isActive={isActive(item.to)}
                      tooltip={item.title}
                      className="max-md:h-11 max-md:text-[15px]"
                    >
                      <Link to={item.to} onClick={close}>
                        <item.icon />
                        <span>{item.title}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              <SidebarMenuItem>
                <PWAInstallSidebarItem collapsed={collapsed} onDone={close} />
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      {!collapsed && (
        <SidebarFooter className="border-t border-sidebar-border">
          <div className="px-2 py-1 text-xs text-muted-foreground">
            <p className="truncate font-medium text-foreground">{currentRole ?? "Authenticated"}</p>
            <p className="truncate">{currentUserEmail}</p>
          </div>
        </SidebarFooter>
      )}
    </Sidebar>
  );
}
