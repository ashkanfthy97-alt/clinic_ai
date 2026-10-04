import { Skeleton } from "@/components/ui/skeleton";
import { t } from "@/lib/i18n";

/** Shared route-segment fallback; Next wraps app pages in Suspense with this file. */
export default function AppLoading() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={t.a11y.loading}
      className="mx-auto max-w-[1440px] space-y-6"
    >
      <div className="space-y-2">
        <Skeleton className="h-4 w-36 motion-reduce:animate-none" />
        <Skeleton className="h-9 w-48 motion-reduce:animate-none" />
        <Skeleton className="h-5 w-72 max-w-full motion-reduce:animate-none" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <Skeleton className="h-28 motion-reduce:animate-none" />
        <Skeleton className="h-28 motion-reduce:animate-none" />
        <Skeleton className="hidden h-28 motion-reduce:animate-none xl:block" />
      </div>
      <Skeleton className="h-[min(60vh,560px)] min-h-64 motion-reduce:animate-none" />
    </div>
  );
}
