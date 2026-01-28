"use client";

import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { Sol13Client, createSol13Client, Sol13Market, Sol13Config } from '@/lib/sol13-client';
import { PublicKey } from '@solana/web3.js';
import {
  useSol13Config,
  useSol13Markets,
  useActiveSol13Markets,
  useSol13UserPositions,
  useSol13QueryInvalidation,
} from '@/hooks/useSol13Queries';

interface Sol13ContextType {
  client: Sol13Client | null;
  config: Sol13Config | null;
  markets: Sol13Market[];
  isLoading: boolean;
  error: string | null;
  refreshMarkets: () => void;
  refreshConfig: () => void;
  refreshUserPositions: () => void;
  invalidateAll: () => void;
}

const Sol13Context = createContext<Sol13ContextType>({
  client: null,
  config: null,
  markets: [],
  isLoading: true,
  error: null,
  refreshMarkets: () => {},
  refreshConfig: () => {},
  refreshUserPositions: () => {},
  invalidateAll: () => {},
});

interface Sol13ProviderProps {
  children: ReactNode;
}

// Internal component that waits for wallet context
function Sol13ProviderInternal({ children }: Sol13ProviderProps) {
  const { connection } = useConnection();
  const { wallet, connected, publicKey } = useWallet();

  const [client, setClient] = useState<Sol13Client | null>(null);
  const [clientError, setClientError] = useState<string | null>(null);
  const [isInitializing, setIsInitializing] = useState(true);

  // TanStack Query hooks
  const configQuery = useSol13Config(client);
  const marketsQuery = useSol13Markets(client);
  const {
    invalidateMarkets,
    invalidateConfig,
    invalidateUserPositions,
    invalidateAll,
  } = useSol13QueryInvalidation();

  // Initialize Sol13 client when wallet/connection changes
  useEffect(() => {
    const initializeClient = async (retryCount = 0) => {
      try {
        setIsInitializing(true);
        setClientError(null);

        console.log('🔧 Initializing Sol13 client...', {
          hasConnection: !!connection,
          hasWallet: !!wallet,
          connected,
          publicKey: publicKey?.toString(),
          retry: retryCount
        });

        // Create proper AnchorWallet interface if wallet is connected
        let anchorWallet = undefined;
        if (connected && wallet && publicKey) {
          anchorWallet = {
            publicKey: publicKey,
            signTransaction: (wallet as any).signTransaction?.bind(wallet) || (wallet as any).adapter?.signTransaction?.bind(wallet.adapter),
            signAllTransactions: (wallet as any).signAllTransactions?.bind(wallet) || (wallet as any).adapter?.signAllTransactions?.bind(wallet.adapter),
          };
          console.log(' Created AnchorWallet interface for Sol13Client');
        } else {
          console.log('⚠️ Wallet not connected, creating Sol13Client without wallet');
        }

        // Add timeout to prevent hanging
        const clientPromise = createSol13Client(anchorWallet);
        const timeoutPromise = new Promise((_, reject) =>
          setTimeout(() => reject(new Error('Client initialization timeout')), 10000)
        );

        const newClient = await Promise.race([clientPromise, timeoutPromise]) as Sol13Client;

        // Ensure client has expected methods before setting it
        if (newClient && typeof newClient.getConfig === 'function') {
          setClient(newClient);
          console.log(' Sol13 client initialized successfully');
        } else {
          throw new Error('Client initialization returned invalid client object');
        }
      } catch (error) {
        console.error('❌ Failed to initialize Sol13 client:', error);

        // Retry once if it fails
        if (retryCount === 0) {
          console.log('🔄 Retrying client initialization...');
          setTimeout(() => initializeClient(1), 2000);
          return;
        }

        setClientError(error instanceof Error ? error.message : 'Unknown error');
      } finally {
        setIsInitializing(false);
      }
    };

    if (connection) {
      initializeClient();
    } else {
      setIsInitializing(false);
    }
  }, [connection, wallet, connected, publicKey]);

  // Separate effect to update wallet on existing client
  useEffect(() => {
    if (client && client.updateWallet) {
      let anchorWallet = null;
      if (connected && wallet && publicKey) {
        anchorWallet = {
          publicKey: publicKey,
          signTransaction: (wallet as any).signTransaction?.bind(wallet) || (wallet as any).adapter?.signTransaction?.bind(wallet.adapter),
          signAllTransactions: (wallet as any).signAllTransactions?.bind(wallet) || (wallet as any).adapter?.signAllTransactions?.bind(wallet.adapter),
        };
      }
      client.updateWallet(anchorWallet);
    }
  }, [client, wallet, connected, publicKey]);

  // Refresh functions
  const refreshMarkets = () => invalidateMarkets();
  const refreshConfig = () => invalidateConfig();
  const refreshUserPositions = () => invalidateUserPositions();

  const contextValue = {
    client,
    config: configQuery.data || null,
    markets: marketsQuery.data || [],
    isLoading: isInitializing || configQuery.isLoading || marketsQuery.isLoading,
    error: clientError || configQuery.error?.message || marketsQuery.error?.message || null,
    refreshMarkets,
    refreshConfig,
    refreshUserPositions,
    invalidateAll,
  };

  return (
    <Sol13Context.Provider value={contextValue}>
      {children}
    </Sol13Context.Provider>
  );
}

export function Sol13Provider({ children }: Sol13ProviderProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <Sol13Context.Provider value={{
        client: null,
        config: null,
        markets: [],
        isLoading: true,
        error: null,
        refreshMarkets: () => {},
        refreshConfig: () => {},
        refreshUserPositions: () => {},
        invalidateAll: () => {},
      }}>
        {children}
      </Sol13Context.Provider>
    );
  }

  return <Sol13ProviderInternal>{children}</Sol13ProviderInternal>;
}

// Hooks to use the contexts
export const useSol13 = () => useContext(Sol13Context);
export const useActiveMarkets = () => {
  const { client } = useSol13();
  const result = useActiveSol13Markets(client);
  return result.data || []; // Always return an array
};
export const useUserPositions = (userPublicKey?: PublicKey) => {
  const { client, markets } = useSol13();
  return useSol13UserPositions(client, userPublicKey || null, markets);
};