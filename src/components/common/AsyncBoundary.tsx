import type { ReactNode } from "react";
import { Loader2 } from "lucide-react";

interface Props<T> {
  isLoading: boolean;
  isError: boolean;
  error?: unknown;
  data: T | undefined;
  isEmpty?: (data: T) => boolean;
  loadingFallback?: ReactNode;
  errorFallback?: ReactNode;
  emptyFallback?: ReactNode;
  children: (data: T) => ReactNode;
}

/**
 * Standard loading / empty / error wrapper. Every screen that fetches data
 * should render through this so we never ship a screen missing a state.
 */
export function AsyncBoundary<T>({
  isLoading,
  isError,
  data,
  isEmpty,
  loadingFallback,
  errorFallback,
  emptyFallback,
  children,
}: Props<T>) {
  if (isLoading) {
    return (
      loadingFallback ?? (
        <div className="flex items-center justify-center p-8 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
      )
    );
  }
  if (isError || data === undefined) {
    return (
      errorFallback ?? (
        <div className="rounded-md border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          We couldn't load this data. Please try again.
        </div>
      )
    );
  }
  if (isEmpty?.(data)) {
    return (
      emptyFallback ?? (
        <div className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
          Nothing to show yet.
        </div>
      )
    );
  }
  return <>{children(data)}</>;
}
