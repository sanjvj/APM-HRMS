import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import { toAppError } from "@/lib/errors";

export const getRouter = () => {
  // Ported from src/lib/queryClient.ts (pre-migration defaults).
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        gcTime: 5 * 60_000,
        retry: (failureCount, error) => {
          const code = (error as { code?: string })?.code;
          const causeCode = (error as { cause?: { code?: string } })?.cause?.code;
          if (code === "RLS_DENIED" || code === "42501") return false;
          if (code === "UNKNOWN" && ["PGRST001", "PGRST002"].includes(causeCode ?? "")) {
            return failureCount < 5;
          }
          return failureCount < 3;
        },
        retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 8000),
        refetchOnWindowFocus: false,
      },
      mutations: {
        onError: (err) => {
          const e = toAppError(err);
          if (import.meta.env.DEV) console.warn("[mutation error]", e.code, e.message);
        },
      },
    },
  });

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
  });

  return router;
};
