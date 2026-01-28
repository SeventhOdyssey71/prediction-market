"use client";

import React, { useMemo, useCallback, useState, useEffect } from "react";
import {
  ConnectionProvider,
  WalletProvider as SolanaWalletProvider,
} from "@solana/wallet-adapter-react";
import { WalletAdapterNetwork, WalletError } from "@solana/wallet-adapter-base";
import type { Adapter } from "@solana/wallet-adapter-base";
import {
  WalletModalProvider,
  WalletDisconnectButton,
  WalletMultiButton,
} from "@solana/wallet-adapter-react-ui";
import { clusterApiUrl } from "@solana/web3.js";

// Default styles that can be overridden
require("@solana/wallet-adapter-react-ui/styles.css");

interface WalletProviderProps {
  children: React.ReactNode;
}

export function WalletProvider({ children }: WalletProviderProps) {
  const [wallets, setWallets] = useState<Adapter[]>([]);
  const [mounted, setMounted] = useState(false);
  const [walletsReady, setWalletsReady] = useState(false);

  // Configure the network - MAINNET
  const network = WalletAdapterNetwork.Mainnet;

  // Multiple high-performance mainnet RPC endpoints for failover
  const endpoint = useMemo(() => {
    // Primary: dRPC (fastest - 591ms)
    // Fallbacks: Allnodes, LeoRPC, GenesysGo, Solana Foundation
    const mainnetRPCs = [
      "https://solana.drpc.org",
      "https://solana-rpc.publicnode.com",
      "https://solana.leorpc.com/?api_key=FREE",
      "https://api.mainnet.solana.com",
      "https://api.mainnet-beta.solana.com"
    ];

    return process.env.NEXT_PUBLIC_RPC_URL || mainnetRPCs[0];
  }, [network]);

  // Dynamically import wallet adapters to avoid SSR issues
  useEffect(() => {
    setMounted(true);

    const loadWallets = async () => {
      try {
        console.log('🔄 Loading wallet adapters...');

        // Add timeout to prevent hanging
        const walletModule = await Promise.race([
          import("@solana/wallet-adapter-wallets"),
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error('Wallet loading timeout')), 10000)
          )
        ]) as any;

        const {
          PhantomWalletAdapter,
          SolflareWalletAdapter,
        } = walletModule;

        // Create wallet adapters with comprehensive support and error handling
        const walletAdapters: Adapter[] = [];

        try {
          walletAdapters.push(new PhantomWalletAdapter());
        } catch (e) {
          console.warn('PhantomWalletAdapter failed to load:', e);
        }

        try {
          walletAdapters.push(new SolflareWalletAdapter());
        } catch (e) {
          console.warn('SolflareWalletAdapter failed to load:', e);
        }

        // Add more popular wallet adapters for better user experience
        try {
          if (walletModule.BackpackWalletAdapter) {
            walletAdapters.push(new walletModule.BackpackWalletAdapter());
          }
        } catch (e) {
          console.warn('BackpackWalletAdapter failed to load:', e);
        }

        try {
          if (walletModule.GlowWalletAdapter) {
            walletAdapters.push(new walletModule.GlowWalletAdapter());
          }
        } catch (e) {
          console.warn('GlowWalletAdapter failed to load:', e);
        }


        // Deduplicate wallets by name to avoid duplicate key errors
        const uniqueWallets = walletAdapters.filter((wallet, index, self) =>
          index === self.findIndex(w => w.name === wallet.name)
        );

        console.log('🔌 Successfully loaded wallet adapters:', uniqueWallets.map(w => w.name));
        setWallets(uniqueWallets);
        setWalletsReady(true);
      } catch (error) {
        console.error('❌ Failed to load wallet adapters:', error);
        // Still mark as ready with empty array to prevent infinite loading
        setWallets([]);
        setWalletsReady(true);
      }
    };

    loadWallets();
  }, []);

  // Handle wallet errors with better logging
  const onError = useCallback(
    (error: WalletError) => {
      console.warn('⚠️ Wallet error:', error?.name, error?.message);

      // Log specific error types for debugging
      if (error?.name === 'WalletNotReadyError') {
        console.log('💡 Wallet not ready - user needs to install wallet extension');
      } else if (error?.name === 'WalletConnectionError') {
        console.log('💡 Wallet connection failed - user may have rejected connection');
      } else if (error?.name === 'WalletDisconnectedError') {
        console.log('💡 Wallet disconnected by user');
      }
    },
    []
  );

  // Always render immediately - no loading screens!
  // Wallets will load in the background while the platform is usable

  // Always render, even if wallets are still loading
  console.log(` Rendering WalletProvider with ${wallets.length} wallet adapters (ready: ${walletsReady})`);

  return (
    <ConnectionProvider endpoint={endpoint}>
      <SolanaWalletProvider
        wallets={wallets} // This will start as empty array and fill as wallets load
        onError={onError}
        autoConnect={walletsReady} // Only auto-connect when wallets are actually ready
        localStorageKey="thirteen-solana-wallet"
      >
        <WalletModalProvider>{children}</WalletModalProvider>
      </SolanaWalletProvider>
    </ConnectionProvider>
  );
}

// Export common wallet components for easy use
export { WalletMultiButton, WalletDisconnectButton };
