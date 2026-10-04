import { Skeleton } from "@/components/ui/skeleton";
import { t } from "@/lib/i18n";

export default function AuthLoading() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={t.a11y.loading}
      className="flex min-h-dvh items-center justify-center bg-app px-6 py-12"
    >
      <div className="w-full max-w-md space-y-6 rounded-[18px] border border-hairline bg-surface p-8 shadow-card">
        <Skeleton className="mx-auto h-8 w-36 motion-reduce:animate-none" />
        <Skeleton className="mx-auto h-8 w-48 motion-reduce:animate-none" />
        <div className="space-y-3 pt-5">
          <Skeleton className="h-4 w-20 motion-reduce:animate-none" />
          <Skeleton className="h-12 motion-reduce:animate-none" />
          <Skeleton className="h-4 w-24 pt-2 motion-reduce:animate-none" />
          <Skeleton className="h-12 motion-reduce:animate-none" />
          <Skeleton className="mt-2 h-12 motion-reduce:animate-none" />
        </div>
      </div>
    </div>
  );
}
