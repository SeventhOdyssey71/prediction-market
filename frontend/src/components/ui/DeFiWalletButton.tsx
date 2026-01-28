"use client";

import { useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { Button } from "@/components/ui/button";
import { Wallet, ChevronDown, Copy, ExternalLink, LogOut } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function DeFiWalletButton() {
  const { publicKey, disconnect, connected, connecting } = useWallet();
  const [copied, setCopied] = useState(false);

  const copyAddress = async () => {
    if (publicKey) {
      await navigator.clipboard.writeText(publicKey.toString());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const shortenAddress = (address: string) => {
    return `${address.slice(0, 4)}...${address.slice(-4)}`;
  };

  const openExplorer = () => {
    if (publicKey) {
      window.open(`https://explorer.solana.com/address/${publicKey.toString()}`, '_blank');
    }
  };

  if (!connected) {
    return (
      <div className="relative">
        {/* Hide the default button and use our custom styling */}
        <WalletMultiButton className="opacity-0 absolute inset-0 w-full h-full cursor-pointer" />
        <Button className="defi-btn-primary relative flex items-center space-x-2 font-semibold">
          <Wallet className="h-4 w-4" />
          <span>{connecting ? "Connecting..." : "Connect Wallet"}</span>
        </Button>
      </div>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button className="defi-btn-secondary flex items-center space-x-2 font-semibold">
          <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
          <Wallet className="h-4 w-4" />
          <span className="font-space-mono">{shortenAddress(publicKey!.toString())}</span>
          <ChevronDown className="h-3 w-3" />
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        className="w-64 glass border border-border/50 backdrop-blur-xl"
        align="end"
      >
        {/* Wallet Info */}
        <div className="p-3 border-b border-border/30">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 bg-gradient-to-br from-primary to-defi-blue rounded-xl flex items-center justify-center">
              <Wallet className="h-5 w-5 text-primary-foreground" />
            </div>
            <div>
              <div className="text-sm font-semibold text-foreground">Connected</div>
              <div className="text-xs text-muted-foreground font-space-mono">
                {shortenAddress(publicKey!.toString())}
              </div>
            </div>
          </div>
        </div>

        {/* Actions */}
        <DropdownMenuItem
          onClick={copyAddress}
          className="flex items-center space-x-3 cursor-pointer hover:bg-accent/50 transition-colors"
        >
          <Copy className="h-4 w-4" />
          <span>{copied ? "Copied!" : "Copy Address"}</span>
        </DropdownMenuItem>

        <DropdownMenuItem
          onClick={openExplorer}
          className="flex items-center space-x-3 cursor-pointer hover:bg-accent/50 transition-colors"
        >
          <ExternalLink className="h-4 w-4" />
          <span>View on Explorer</span>
        </DropdownMenuItem>

        <DropdownMenuSeparator className="bg-border/30" />

        <DropdownMenuItem
          onClick={disconnect}
          className="flex items-center space-x-3 cursor-pointer hover:bg-destructive/10 hover:text-destructive transition-colors"
        >
          <LogOut className="h-4 w-4" />
          <span>Disconnect</span>
        </DropdownMenuItem>

        {/* Network Indicator */}
        <div className="p-3 border-t border-border/30">
          <div className="flex items-center justify-center space-x-2">
            <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
            <span className="text-xs font-space-mono font-bold text-green-400">DEVNET</span>
          </div>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}