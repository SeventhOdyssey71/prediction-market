"use client";

import React, { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class WalletErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    // Check if this is a wallet context error
    if (error.message.includes('WalletContext without providing one')) {
      return { hasError: true, error };
    }
    // For other errors, don't catch them
    return { hasError: false, error: null };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    // Only log wallet context errors
    if (error.message.includes('WalletContext without providing one')) {
      console.log('🔄 Wallet context not ready, waiting for initialization...');
    }
  }

  componentDidUpdate() {
    // Auto-recover after a short delay
    if (this.state.hasError) {
      setTimeout(() => {
        this.setState({ hasError: false, error: null });
      }, 500);
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-gradient-to-b from-black to-gray-900 text-white flex items-center justify-center">
          <div className="text-center">
            <h2 className="text-xl font-semibold mb-2">Initializing Wallet Connection...</h2>
            <div className="animate-spin w-6 h-6 border-2 border-white border-t-transparent rounded-full mx-auto"></div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}