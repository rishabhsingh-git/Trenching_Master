import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { logClientError } from "@/utils/errors";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      // Keep queries fresh and reduce refetch noise in most SaaS views.
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    },
  },
  queryCache: new QueryCache({
    onError: (error) => logClientError(error),
  }),
  mutationCache: new MutationCache({
    onError: (error) => logClientError(error),
  }),
});

