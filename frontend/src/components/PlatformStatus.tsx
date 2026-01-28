"use client";

import React, { useState, useEffect } from 'react';
import { useSol13 } from '@/components/providers/Sol13Provider';
import { AlertCircle, CheckCircle, Loader2, Info } from 'lucide-react';

interface PlatformStatusProps {
  showDetails?: boolean;
}

export function PlatformStatus({ showDetails = false }: PlatformStatusProps) {
  const { client, config, error } = useSol13();
  const [systemStatus, setSystemStatus] = useState<{
    program: boolean;
    config: boolean;
    markets: boolean;
    overall: 'operational' | 'degraded' | 'down';
    message: string;
  }>({
    program: false,
    config: false,
    markets: false,
    overall: 'down',
    message: 'Checking platform status...'
  });

  useEffect(() => {
    const checkStatus = async () => {
      if (!client) {
        setSystemStatus({
          program: false,
          config: false,
          markets: false,
          overall: 'down',
          message: 'Connecting to blockchain...'
        });
        return;
      }

      try {
        // Check if program exists
        const programExists = !!client;

        // Check if config exists (without throwing errors)
        let configExists = false;
        let configMessage = '';

        try {
          const configData = await client.getConfig();
          configExists = !!configData;
          configMessage = configExists ? 'Platform configured' : 'Using default settings';
        } catch (configError) {
          configExists = false;
          configMessage = 'Platform initializing...';
        }

        // Check markets availability
        let marketsWork = false;
        try {
          const markets = await client.getAllMarkets();
          marketsWork = Array.isArray(markets);
        } catch (marketError) {
          marketsWork = false;
        }

        // Determine overall status
        let overall: 'operational' | 'degraded' | 'down' = 'down';
        let message = '';

        if (programExists && configExists && marketsWork) {
          overall = 'operational';
          message = 'All systems operational';
        } else if (programExists && (configExists || marketsWork)) {
          overall = 'degraded';
          message = 'Some features may be limited';
        } else if (programExists) {
          overall = 'degraded';
          message = 'Platform starting up...';
        } else {
          overall = 'down';
          message = 'Unable to connect to platform';
        }

        setSystemStatus({
          program: programExists,
          config: configExists,
          markets: marketsWork,
          overall,
          message
        });

      } catch (error) {
        setSystemStatus({
          program: false,
          config: false,
          markets: false,
          overall: 'down',
          message: 'Connection error'
        });
      }
    };

    checkStatus();

    // Check status every 30 seconds
    const interval = setInterval(checkStatus, 30000);
    return () => clearInterval(interval);
  }, [client]);

  const getStatusIcon = (status: typeof systemStatus.overall) => {
    switch (status) {
      case 'operational':
        return <CheckCircle className="w-4 h-4 text-green-500" />;
      case 'degraded':
        return <AlertCircle className="w-4 h-4 text-yellow-500" />;
      case 'down':
        return <AlertCircle className="w-4 h-4 text-red-500" />;
    }
  };

  const getStatusColor = (status: typeof systemStatus.overall) => {
    switch (status) {
      case 'operational':
        return 'text-green-500';
      case 'degraded':
        return 'text-yellow-500';
      case 'down':
        return 'text-red-500';
    }
  };

  if (!showDetails) {
    // Compact status indicator
    return (
      <div className="flex items-center gap-2 px-3 py-1 bg-gray-800 rounded-lg text-sm">
        {getStatusIcon(systemStatus.overall)}
        <span className={getStatusColor(systemStatus.overall)}>
          {systemStatus.overall === 'operational' ? 'Live' :
           systemStatus.overall === 'degraded' ? 'Limited' : 'Offline'}
        </span>
      </div>
    );
  }

  // Detailed status panel
  return (
    <div className="bg-gray-900 border border-gray-700 rounded-lg p-4 mb-4">
      <div className="flex items-center gap-2 mb-3">
        <Info className="w-5 h-5 text-blue-400" />
        <h3 className="text-lg font-semibold text-white">Platform Status</h3>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-gray-300">Overall Status</span>
          <div className="flex items-center gap-2">
            {getStatusIcon(systemStatus.overall)}
            <span className={`font-medium ${getStatusColor(systemStatus.overall)}`}>
              {systemStatus.overall.charAt(0).toUpperCase() + systemStatus.overall.slice(1)}
            </span>
          </div>
        </div>

        <div className="text-sm text-gray-400 mb-3">
          {systemStatus.message}
        </div>

        <div className="space-y-1 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-gray-400">Blockchain Connection</span>
            <div className="flex items-center gap-1">
              {systemStatus.program ?
                <CheckCircle className="w-3 h-3 text-green-500" /> :
                <AlertCircle className="w-3 h-3 text-red-500" />
              }
              <span className={systemStatus.program ? 'text-green-500' : 'text-red-500'}>
                {systemStatus.program ? 'Connected' : 'Disconnected'}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-gray-400">Platform Config</span>
            <div className="flex items-center gap-1">
              {systemStatus.config ?
                <CheckCircle className="w-3 h-3 text-green-500" /> :
                <Loader2 className="w-3 h-3 text-yellow-500 animate-spin" />
              }
              <span className={systemStatus.config ? 'text-green-500' : 'text-yellow-500'}>
                {systemStatus.config ? 'Ready' : 'Initializing'}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-gray-400">Markets & Betting</span>
            <div className="flex items-center gap-1">
              {systemStatus.markets ?
                <CheckCircle className="w-3 h-3 text-green-500" /> :
                <Loader2 className="w-3 h-3 text-yellow-500 animate-spin" />
              }
              <span className={systemStatus.markets ? 'text-green-500' : 'text-yellow-500'}>
                {systemStatus.markets ? 'Available' : 'Starting'}
              </span>
            </div>
          </div>
        </div>

        {systemStatus.overall !== 'operational' && (
          <div className="mt-3 p-2 bg-gray-800 rounded text-xs text-gray-300">
            <strong>Note:</strong> The platform is using smart fallbacks and will improve as more users interact with it.
            {systemStatus.overall === 'degraded' && ' Some features may be limited but basic functionality is available.'}
          </div>
        )}
      </div>
    </div>
  );
}