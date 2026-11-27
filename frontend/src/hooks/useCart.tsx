import React, { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../services/api';
import { CartItem, PriceQuote } from '../types';

interface CartContextValue {
  items: CartItem[];
  itemCount: number;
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

  const addItem = (item: Omit<CartItem, 'id'>) => {
    const id = `ci-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setItems((prev) => [...prev, { ...item, id }]);
  };

  const updateQuantity = async (id: string, quantity: number) => {
    const target = items.find((i) => i.id === id);
    if (!target) return;
    const clampedQty = Math.max(target.product.min_quantity, Math.min(target.product.max_quantity, quantity));

    try {
      const quote = await api.post<PriceQuote>('/pricing/calculate', {
        product_id: target.product.id,
        width_mm: target.configuration.width_mm,
        height_mm: target.configuration.height_mm,
        quantity: clampedQty,
        selected_option_ids: target.configuration.selected_option_ids,
      });

      setItems((prev) =>
        prev.map((i) => (i.id === id ? { ...i, quantity: clampedQty, quote } : i))
      );
    } catch {
      // Ignore invalid recalculation
    }
  };

  const removeItem = (id: string) => {
    setItems((prev) => prev.filter((i) => i.id !== id));
  };

  const clearCart = () => setItems([]);

  const itemCount = items.length;
  const subtotal = round2(items.reduce((s, i) => s + i.quote.subtotal, 0));
  const discountTotal = round2(items.reduce((s, i) => s + i.quote.discount_amount, 0));
  const taxTotal = round2(items.reduce((s, i) => s + i.quote.tax_amount, 0));
  const grandTotal = round2(items.reduce((s, i) => s + i.quote.total, 0));

  return (
    <CartContext.Provider
      value={{
        items,
        itemCount,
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
