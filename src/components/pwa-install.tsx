import {
  CheckCircle2,
  Download,
  MoreVertical,
  PlusSquare,
  Share,
  Smartphone,
  WifiOff,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useOnlineStatus, usePWAInstall } from "@/hooks/use-pwa-install";

const DISMISS_KEY = "erp_pwa_banner_dismissed";

/** Registers the portal service worker once in the browser. */
export function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const register = () => {
      void navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
        // Ignore registration errors in restricted preview/iframe contexts.
      });
    };
    if (document.readyState === "complete") {
      register();
    } else {
      window.addEventListener("load", register, { once: true });
      return () => window.removeEventListener("load", register);
    }
    return undefined;
  }, []);

  return null;
}

function InstallGuideDialog({
  open,
  onOpenChange,
  isIOS,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isIOS: boolean;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100%-1.5rem)] rounded-2xl p-5 sm:max-w-md sm:p-6">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Smartphone className="size-5 text-primary" />
            {isIOS ? "Install on iPhone or iPad" : "Install on your device"}
          </DialogTitle>
          <DialogDescription>
            Add Enterprise Reporting Portal to your home screen for full-screen, one-tap access.
          </DialogDescription>
        </DialogHeader>
        {isIOS ? (
          <ol className="space-y-3 text-sm text-foreground">
            <li className="flex items-start gap-3">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                <Share className="size-4" />
              </span>
              <span>
                Tap the <strong>Share</strong> button in Safari&apos;s toolbar.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                <PlusSquare className="size-4" />
              </span>
              <span>
                Scroll down and tap <strong>Add to Home Screen</strong>.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                <CheckCircle2 className="size-4" />
              </span>
              <span>
                Tap <strong>Add</strong> in the top-right corner to finish.
              </span>
            </li>
          </ol>
        ) : (
          <ol className="space-y-3 text-sm text-foreground">
            <li className="flex items-start gap-3">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                <MoreVertical className="size-4" />
              </span>
              <span>
                Open your browser menu (<strong>⋮</strong> in Chrome or Edge).
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                <Download className="size-4" />
              </span>
              <span>
                Select <strong>Install app</strong> or <strong>Add to Home screen</strong>.
              </span>
            </li>
          </ol>
        )}
        <DialogFooter>
          <Button className="h-11 w-full sm:h-9" onClick={() => onOpenChange(false)}>
            Got it
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Dismissible inline install prompt shown on Home when running in a browser tab
 * and the app is installable (or on iOS Safari). Uses no fixed chrome height.
 */
export function PWAInstallBanner() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [dismissed, setDismissed] = useState(true);
  const [guideOpen, setGuideOpen] = useState(false);

  useEffect(() => {
    try {
      setDismissed(window.localStorage.getItem(DISMISS_KEY) === "1");
    } catch {
      setDismissed(false);
    }
  }, []);

  if (isInstalled || dismissed || (!isInstallable && !isIOS)) return null;

  const dismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // Ignore storage errors in private browsing mode.
    }
  };

  return (
    <>
      <div className="mb-3 flex items-center gap-3 rounded-xl border bg-card p-3 shadow-(--shadow-card) sm:mb-4">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <Smartphone className="size-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-foreground">Install Reporting Portal</p>
          <p className="truncate text-xs text-muted-foreground">
            {isIOS ? "Add to your iPhone or iPad home screen" : "One-tap full-screen mobile app"}
          </p>
        </div>
        <Button
          size="sm"
          className="h-9 shrink-0 px-3"
          onClick={() => {
            if (isInstallable) void install();
            else setGuideOpen(true);
          }}
        >
          <Download className="size-3.5" />
          Install
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="size-9 shrink-0"
          aria-label="Dismiss install prompt"
          onClick={dismiss}
        >
          <X className="size-4" />
        </Button>
      </div>
      <InstallGuideDialog open={guideOpen} onOpenChange={setGuideOpen} isIOS={isIOS} />
    </>
  );
}

/** Dedicated install card for Settings page showing current installation status. */
export function PWAInstallSettingsCard() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);

  return (
    <>
      <section className="mt-4 rounded-xl border bg-card p-4 shadow-(--shadow-card) sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
              {isInstalled ? (
                <CheckCircle2 className="size-5 text-emerald-600" />
              ) : (
                <Smartphone className="size-5" />
              )}
            </div>
            <div>
              <h2 className="text-base font-semibold text-foreground">Mobile &amp; desktop app</h2>
              <p className="mt-0.5 text-sm text-muted-foreground">
                {isInstalled
                  ? "Installed on this device and running as a standalone app."
                  : "Install Reporting Portal to your home screen for fast, full-screen access."}
              </p>
            </div>
          </div>
          {!isInstalled ? (
            <Button
              size="sm"
              className="h-11 w-full shrink-0 sm:h-9 sm:w-auto"
              onClick={() => {
                if (isInstallable) void install();
                else setGuideOpen(true);
              }}
            >
              <Download className="size-4" />
              {isIOS ? "How to install" : "Install app"}
            </Button>
          ) : null}
        </div>
      </section>
      <InstallGuideDialog open={guideOpen} onOpenChange={setGuideOpen} isIOS={isIOS} />
    </>
  );
}

/** Subtle non-intrusive notice shown when the device loses network connectivity. */
export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-50 flex items-center justify-center gap-2 rounded-xl border border-amber-500/30 bg-amber-600 px-3.5 py-2.5 text-xs font-medium text-white shadow-lg md:inset-x-auto md:bottom-4 md:left-4 md:justify-start"
    >
      <WifiOff className="size-4 shrink-0" />
      <span>You are offline — reconnect to load live Power BI reports.</span>
    </div>
  );
}

/** Hook helper used by sidebar menu to trigger native install or open instructions. */
export function PWAInstallSidebarItem({
  collapsed,
  onDone,
}: {
  collapsed: boolean;
  onDone?: () => void;
}) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);

  if (isInstalled || (!isInstallable && !isIOS)) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          onDone?.();
          if (isInstallable) void install();
          else setGuideOpen(true);
        }}
        title="Install app"
        className="flex h-11 w-full items-center gap-2 rounded-md px-2 text-left text-[15px] font-medium text-primary transition-colors hover:bg-sidebar-accent focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sidebar-ring md:h-8 md:text-sm"
      >
        <Download className="size-4 shrink-0" />
        {!collapsed ? <span className="truncate">Install app</span> : null}
      </button>
      <InstallGuideDialog open={guideOpen} onOpenChange={setGuideOpen} isIOS={isIOS} />
    </>
  );
}
