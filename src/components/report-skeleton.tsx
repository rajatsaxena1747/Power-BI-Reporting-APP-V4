import { Skeleton } from "@/components/ui/skeleton";

/**
 * Dashboard-shaped loading skeleton displayed while verifying access or waiting for a
 * Power BI report canvas to finish mounting.
 */
export function ReportCanvasSkeleton({ label = "Loading report…" }: { label?: string }) {
  return (
    <div
      className="flex h-full w-full flex-1 flex-col gap-3 bg-background p-4 sm:gap-4 sm:p-5"
      role="status"
      aria-label={label}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="space-y-1.5">
          <Skeleton className="h-5 w-44 sm:w-64" />
          <Skeleton className="h-3 w-28 sm:w-40" />
        </div>
        <div className="hidden items-center gap-2 sm:flex">
          <Skeleton className="h-8 w-24 rounded-md" />
          <Skeleton className="h-8 w-24 rounded-md" />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Skeleton className="h-20 rounded-lg sm:h-24" />
        <Skeleton className="h-20 rounded-lg sm:h-24" />
        <Skeleton className="h-20 rounded-lg sm:h-24" />
        <Skeleton className="h-20 rounded-lg sm:h-24" />
      </div>

      <div className="grid min-h-[200px] flex-1 grid-cols-1 gap-3 lg:grid-cols-3 sm:gap-4">
        <Skeleton className="min-h-[180px] rounded-lg lg:col-span-2" />
        <Skeleton className="min-h-[180px] rounded-lg" />
      </div>

      <Skeleton className="hidden h-28 rounded-lg sm:block" />
      <span className="sr-only">{label}</span>
    </div>
  );
}
