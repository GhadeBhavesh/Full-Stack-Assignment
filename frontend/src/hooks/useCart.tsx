import React, { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../services/api';
import { CartItem, PriceQuote } from '../types';

interface CartContextValue {
  items: CartItem[];
  itemCount: number;
  totalUnits: number;
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  grandTotal: number;
  addItem: (item: Omit<CartItem, 'id'>) => void;
  updateQuantity: (id: string, quantity: number) => Promise<void>;
  removeItem: (id: string) => void;
  clearCart: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);
const CART_KEY = 'dh_cart_v1';

/**
 * Generates a deterministic configuration key so identical product specs
 * merge instead of creating duplicate cart rows, while differing dimensions,
 * materials, finishes, or designs remain separate items.
 */
export function buildCartConfigKey(item: Omit<CartItem, 'id'>): string {
  const sortedOptions = [...(item.configuration.selected_option_ids || [])].sort().join(',');
  return [
    item.product.id,
    item.configuration.width_mm,
    item.configuration.height_mm,
    item.configuration.orientation,
    sortedOptions,
    item.design_id || '',
    item.artwork_file_id || '',
    (item.configuration.custom_notes || '').trim(),
  ].join('|');
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(CART_KEY);
      return saved ? (JSON.parse(saved) as CartItem[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    localStorage.setItem(CART_KEY, JSON.stringify(items));
  }, [items]);

  const recalculateItemQuote = async (target: CartItem, nextQty: number) => {
    try {
      const quote = await api.post<PriceQuote>('/pricing/calculate', {
        product_id: target.product.id,
        width_mm: target.configuration.width_mm,
        height_mm: target.configuration.height_mm,
        quantity: nextQty,
        selected_option_ids: target.configuration.selected_option_ids,
      });

      setItems((prev) =>
        prev.map((i) => (i.id === target.id ? { ...i, quantity: nextQty, quote } : i))
      );
    } catch {
      // Ignore transient validation failure
    }
  };

  const addItem = (incoming: Omit<CartItem, 'id'>) => {
    const incomingKey = buildCartConfigKey(incoming);
    const existing = items.find((i) => buildCartConfigKey(i) === incomingKey);

    if (existing) {
      const mergedQty = Math.min(
        existing.product.max_quantity,
        existing.quantity + incoming.quantity
      );
      setItems((prev) =>
        prev.map((i) => (i.id === existing.id ? { ...i, quantity: mergedQty } : i))
      );
      void recalculateItemQuote(existing, mergedQty);
      return;
    }

    const id = `ci-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setItems((prev) => [...prev, { ...incoming, id }]);
  };

  const updateQuantity = async (id: string, quantity: number) => {
    const target = items.find((i) => i.id === id);
    if (!target) return;
    const clampedQty = Math.max(
      target.product.min_quantity,
      Math.min(target.product.max_quantity, Math.round(quantity) || target.product.min_quantity)
    );
    await recalculateItemQuote(target, clampedQty);
  };

  const removeItem = (id: string) => {
    setItems((prev) => prev.filter((i) => i.id !== id));
  };

  const clearCart = () => setItems([]);

  const itemCount = items.length;
  const totalUnits = items.reduce((s, i) => s + i.quantity, 0);
  const subtotal = round2(items.reduce((s, i) => s + i.quote.subtotal, 0));
  const discountTotal = round2(items.reduce((s, i) => s + i.quote.discount_amount, 0));
  const taxTotal = round2(items.reduce((s, i) => s + i.quote.tax_amount, 0));
  const grandTotal = round2(items.reduce((s, i) => s + i.quote.total, 0));

  return (
    <CartContext.Provider
      value={{
        items,
        itemCount,
        totalUnits,
        subtotal,
        discountTotal,
        taxTotal,
        grandTotal,
        addItem,
        updateQuantity,
        removeItem,
        clearCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}
