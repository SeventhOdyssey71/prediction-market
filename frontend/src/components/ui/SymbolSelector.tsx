"use client";

import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown } from 'lucide-react';
import { TokenIcon } from '@/components/ui/TokenIcon';

export interface SymbolOption {
  symbol: string;
  name: string;
  price?: number;
  change?: number;
}

interface SymbolSelectorProps {
  selectedSymbol: string;
  options: SymbolOption[];
  onSelect: (symbol: string) => void;
  className?: string;
}

export function SymbolSelector({
  selectedSymbol,
  options,
  onSelect,
  className = ''
}: SymbolSelectorProps) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const selectedOption = options.find(opt => opt.symbol === selectedSymbol) || options[0];

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelect = (symbol: string) => {
    onSelect(symbol);
    setIsOpen(false);
  };

  const formatPrice = (price: number | undefined): string => {
    if (!price) return '$0.00';
    if (price >= 1000) return `$${(price / 1000).toFixed(1)}k`;
    if (price >= 1) return `$${price.toFixed(2)}`;
    return `$${price.toFixed(4)}`;
  };

  const formatChange = (change: number | undefined): string => {
    if (!change) return '0.00%';
    const sign = change >= 0 ? '+' : '';
    return `${sign}${change.toFixed(2)}%`;
  };

  return (
    <div className={`relative ${className}`} ref={dropdownRef}>
      {/* Selected Option Button - Clean Apple Style */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-3 px-4 py-3 rounded-lg bg-transparent border border-border hover:border-white/40 transition-all duration-200 min-w-[140px] font-questrial"
      >
        <TokenIcon symbol={selectedOption.name} size={20} />
        <span className="text-sm font-medium text-white">{selectedOption.symbol}</span>
        <ChevronDown className={`w-4 h-4 text-gray-400 transition-transform duration-200 ml-auto ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {/* Dropdown Menu - Clean Apple Style */}
      {isOpen && (
        <div className="absolute top-full left-0 mt-2 w-64 bg-card border border-border rounded-lg apple-shadow-lg z-50">
          <div className="py-2">
            {options.map((option) => (
              <button
                key={option.symbol}
                onClick={() => handleSelect(option.symbol)}
                className="w-full flex items-center justify-between px-4 py-3 hover:bg-accent/20 transition-colors duration-200 text-left font-questrial"
              >
                <div className="flex items-center gap-3">
                  <TokenIcon symbol={option.name} size={20} />
                  <div className="flex flex-col">
                    <span className="text-sm font-medium text-white">{option.symbol}</span>
                    <span className="text-xs text-muted-foreground">{option.name}</span>
                  </div>
                </div>
                <div className="flex flex-col items-end">
                  <span className="text-sm font-medium text-white">
                    {formatPrice(option.price)}
                  </span>
                  {option.change !== undefined && (
                    <span className={`text-xs font-medium ${
                      option.change >= 0 ? 'text-white' : 'text-gray-400'
                    }`}>
                      {formatChange(option.change)}
                    </span>
                  )}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}