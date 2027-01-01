import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: { queries: {
    staleTime: 60_000,
    gcTime: 10 * 60_000,
    refetchOnWindowFocus: false,
    retry: (count, error) => count < 2 && ![400, 401, 403, 404].includes(error?.status),
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 5000) + Math.random() * 500,
  } },
});
