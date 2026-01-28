"use client";

import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';

// Create a client
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // SOL13 real-time updates: 4 second cache time for markets/positions
      staleTime: 4 * 1000, // 4 seconds before considered stale
      gcTime: 5 * 60 * 1000, // 5 minutes garbage collection time (was cacheTime)
      retry: (failureCount, error) => {
        // Only retry on network errors, not on Solana RPC errors
        if (failureCount >= 3) return false;
        const isNetworkError = !navigator.onLine || error?.message?.includes('fetch');
        return isNetworkError;
      },
      retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 10000), // Exponential backoff
      refetchOnWindowFocus: false, // Don't refetch on window focus for trading interface
      refetchOnReconnect: true, // Refetch when network reconnects
    },
    mutations: {
      retry: (failureCount, error) => {
        // Don't retry failed transactions/mutations
        return false;
      },
    },
  },
});

interface QueryProviderProps {
  children: React.ReactNode;
}

export function QueryProvider({ children }: QueryProviderProps) {
  return (
    <QueryClientProvider client={queryClient}>
      {children}
      {/* Only show devtools in development */}
      {process.env.NODE_ENV === 'development' && (
        <ReactQueryDevtools
          initialIsOpen={false}
        />
      )}
    </QueryClientProvider>
  );
}