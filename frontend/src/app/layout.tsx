import type { Metadata } from "next";
import { Questrial, Space_Mono } from "next/font/google";
import "./globals.css";
import "./wallet-override.css";
import { WalletProvider } from "@/components/providers/WalletProvider";
import { QueryProvider } from "@/components/providers/QueryProvider";
import { Sol13Provider } from "@/components/providers/Sol13Provider";
import { WalletErrorBoundary } from "@/components/providers/WalletErrorBoundary";
import { Toaster } from "@/components/ui/toaster";

const questrial = Questrial({
  weight: '400',
  subsets: ["latin"],
  variable: '--font-questrial'
});

const spaceMono = Space_Mono({
  weight: ['400', '700'],
  subsets: ["latin"],
  variable: '--font-space-mono'
});

export const metadata: Metadata = {
  title: "thirteen. - Solana Prediction Markets",
  description: "13-minute binary prediction markets on Solana with real Pyth oracles and pari-mutuel payouts",
  keywords: ["solana", "prediction market", "defi", "betting", "oracle", "pyth", "binary options"],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className={`${questrial.variable} ${spaceMono.variable} font-questrial antialiased bg-black text-white min-h-screen`}>
        <QueryProvider>
          <WalletErrorBoundary>
            <WalletProvider>
              <Sol13Provider>
                {children}
                <Toaster />
              </Sol13Provider>
            </WalletProvider>
          </WalletErrorBoundary>
        </QueryProvider>
      </body>
    </html>
  );
}