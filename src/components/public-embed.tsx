import { RefreshCw, TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";

import { ReportCanvasSkeleton } from "@/components/report-skeleton";
import { Button } from "@/components/ui/button";

const SLOW_AFTER_MS = 20_000;

/**
 * Frames a dummy report through its public Power BI link, with a loading indicator and a
 * message when it does not arrive. Remount it (change its key) to load the report again.
 */
export function PublicEmbed({
  title,
  url,
  onRetry,
}: {
  title: string;
  url: string;
  onRetry: () => void;
}) {
  const [loaded, setLoaded] = useState(false);
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div className="relative min-h-0 w-full flex-1 overflow-hidden">
      <iframe
        title={title}
        src={url}
        allowFullScreen
        onLoad={() => setLoaded(true)}
        className="absolute inset-0 h-full w-full border-0"
      />
      {loaded ? null : (
        <div
          className={
            slow
              ? "absolute inset-0 flex items-center justify-center bg-background p-6"
              : "absolute inset-0 bg-background"
          }
        >
          {slow ? (
            <div className="max-w-sm text-center" role="alert">
              <TriangleAlert className="mx-auto size-8 text-destructive" />
              <p className="mt-3 text-sm font-medium text-foreground">
                The report could not be loaded
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                Power BI did not respond. Check your internet connection and try again.
              </p>
              <Button size="sm" className="mt-4" onClick={onRetry}>
                <RefreshCw className="size-4" />
                Try again
              </Button>
            </div>
          ) : (
            <ReportCanvasSkeleton label="Loading report…" />
          )}
        </div>
      )}
    </div>
  );
}
