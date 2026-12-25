import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useNavigate,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { AppHeader } from "@/components/app-header";
import { AppSidebar } from "@/components/app-sidebar";
import { MobileBottomNav } from "@/components/mobile-bottom-nav";
import { PortalProvider, usePortal } from "@/components/portal-provider";
import { OfflineIndicator, ServiceWorkerRegistrar } from "@/components/pwa-install";
import { ThemeProvider } from "@/components/theme-provider";
import { SidebarProvider } from "@/components/ui/sidebar";
import { Toaster } from "@/components/ui/sonner";
import { sanitizeRedirectPath } from "@/lib/portal-data";
import { cn } from "@/lib/utils";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    // Replace these placeholders with the app's name and description when first building the app.
    // Each content route, / included, must still set its own head(). Never add og:image or
    // twitter:image here: every page without its own would inherit the root's preview image.
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { title: "Enterprise Reporting Portal" },
      {
        name: "description",
        content:
          "Centralised portal for secure access to Power BI reports by company and business unit.",
      },
      { name: "theme-color", content: "#E41E2B" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "default" },
      { name: "apple-mobile-web-app-title", content: "Reports" },
      { name: "format-detection", content: "telephone=no" },
      { property: "og:title", content: "Enterprise Reporting Portal" },
      {
        property: "og:description",
        content:
          "Centralised portal for secure access to Power BI reports by company and business unit.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      { rel: "manifest", href: "/manifest.webmanifest", crossOrigin: "use-credentials" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600;700&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem("portal_theme");var d=t==="dark"||(t==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d);}catch(e){}})();`;

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head suppressHydrationWarning>
        <HeadContent />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body suppressHydrationWarning>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

const PUBLIC_AUTH_PATHS = new Set(["/login", "/forgot-password", "/reset-password"]);

function PortalShell() {
  const { authStatus } = usePortal();
  const navigate = useNavigate();
  const location = useRouterState({
    select: (s) => ({
      pathname: s.location.pathname,
      searchStr: s.location.searchStr,
    }),
  });

  const isPublicRoute = PUBLIC_AUTH_PATHS.has(location.pathname);
  const isReportViewer = /^\/reports\/[^/]+\/?$/.test(location.pathname);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const prevSidebarOpenRef = useRef<boolean | null>(null);

  useEffect(() => {
    if (isReportViewer) {
      setSidebarOpen((current) => {
        if (prevSidebarOpenRef.current === null) {
          prevSidebarOpenRef.current = current;
        }
        return false;
      });
    } else if (prevSidebarOpenRef.current !== null) {
      const restore = prevSidebarOpenRef.current;
      prevSidebarOpenRef.current = null;
      setSidebarOpen(restore);
    }
  }, [isReportViewer]);

  useEffect(() => {
    if (isPublicRoute) return;
    if (authStatus === "unauthenticated" || authStatus === "denied") {
      const requested = sanitizeRedirectPath(`${location.pathname}${location.searchStr}`);
      void navigate({
        to: "/login",
        search: requested !== "/" ? { redirect: requested } : {},
        replace: true,
      });
    }
  }, [isPublicRoute, authStatus, location.pathname, location.searchStr, navigate]);

  if (isPublicRoute) {
    return <Outlet />;
  }

  if (authStatus !== "authenticated") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <div className="flex items-center gap-2.5 text-sm text-muted-foreground" role="status">
          <Loader2 className="size-5 animate-spin text-primary" />
          Verifying your session…
        </div>
      </div>
    );
  }

  return (
    <SidebarProvider open={sidebarOpen} onOpenChange={setSidebarOpen}>
      <div className="flex min-h-[100dvh] w-full">
        <AppSidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <AppHeader />
          <main
            className={cn(
              "flex-1",
              isReportViewer
                ? "flex min-h-0 flex-col px-2 pt-2 pb-[calc(4.75rem+env(safe-area-inset-bottom))] md:px-3.5 md:py-2.5"
                : "px-4 pt-4 pb-[calc(5.25rem+env(safe-area-inset-bottom))] md:px-8 md:py-6",
            )}
          >
            <Outlet />
          </main>
          <MobileBottomNav />
        </div>
      </div>
    </SidebarProvider>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <ThemeProvider>
        <PortalProvider>
          <ServiceWorkerRegistrar />
          <PortalShell />
          <OfflineIndicator />
          <Toaster position="top-right" />
        </PortalProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
