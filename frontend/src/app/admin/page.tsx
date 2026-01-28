"use client";

import React, { useState } from 'react';
import { Button } from '@/components/ui/button';

export default function AdminPage() {
  const [isCreating, setIsCreating] = useState(false);
  const [isManaging, setIsManaging] = useState(false);
  const [results, setResults] = useState<any>(null);

  const createMarkets = async () => {
    setIsCreating(true);
    setResults(null);

    try {
      const response = await fetch('/api/markets/auto-manage', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      const data = await response.json();
      setResults(data);
    } catch (error) {
      setResults({ success: false, error: (error as Error).message });
    } finally {
      setIsCreating(false);
    }
  };

  const checkStatus = async () => {
    setIsManaging(true);

    try {
      const response = await fetch('/api/markets/auto-manage', {
        method: 'GET',
      });

      const data = await response.json();
      setResults(data);
    } catch (error) {
      setResults({ success: false, error: (error as Error).message });
    } finally {
      setIsManaging(false);
    }
  };

  return (
    <div className="min-h-screen bg-black text-white p-8">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-3xl font-bold mb-8">SOL13 Admin Panel</h1>

        <div className="space-y-6">
          <div className="bg-gray-900 p-6 rounded-lg">
            <h2 className="text-xl font-semibold mb-4">Market Management</h2>
            <p className="text-gray-400 mb-4">
              Manually trigger market creation and management. Use this to create markets immediately.
            </p>

            <div className="flex gap-4">
              <Button
                onClick={createMarkets}
                disabled={isCreating}
                className="bg-green-600 hover:bg-green-700"
              >
                {isCreating ? 'Creating Markets...' : 'Create/Manage Markets'}
              </Button>

              <Button
                onClick={checkStatus}
                disabled={isManaging}
                variant="outline"
              >
                {isManaging ? 'Checking...' : 'Check Status'}
              </Button>
            </div>
          </div>

          <div className="bg-gray-900 p-6 rounded-lg">
            <h2 className="text-xl font-semibold mb-4">Important Notes</h2>
            <ul className="text-gray-400 space-y-2">
              <li>• Cron job runs once daily at 8:00 AM UTC (free Vercel account limit)</li>
              <li>• Use the manual trigger above to create markets immediately</li>
              <li>• Each market lasts 13 minutes with a 10-second gap</li>
              <li>• Markets auto-resolve when they end</li>
              <li>• Users can bet Up/Down on price movements</li>
              <li>• Winners can claim their rewards after resolution</li>
            </ul>
          </div>

          {results && (
            <div className="bg-gray-900 p-6 rounded-lg">
              <h2 className="text-xl font-semibold mb-4">Results</h2>
              <pre className="text-sm bg-gray-800 p-4 rounded overflow-auto">
                {JSON.stringify(results, null, 2)}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}