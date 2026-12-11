"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { useAuth } from '@/contexts/auth-context';
import { cartService } from '@/services/cart.service';
import type {
  CartCheckoutPayload,
  CartItemCreatePayload,
  CartItemUpdatePayload,
  CartResponse,
} from '@/types/cart';
import type { OrderResponse } from '@/types/order';

interface CartContextType {
  cart: CartResponse | null;
  isLoading: boolean;
  totalItems: number;
  refreshCart: () => Promise<void>;
  addItem: (payload: CartItemCreatePayload) => Promise<CartResponse>;
  updateItem: (itemId: number, payload: CartItemUpdatePayload) => Promise<CartResponse>;
  removeItem: (itemId: number) => Promise<CartResponse>;
  clearCart: () => Promise<CartResponse>;
  checkout: (payload: CartCheckoutPayload) => Promise<OrderResponse>;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export function CartProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoading: isAuthLoading } = useAuth();
  const [cart, setCart] = useState<CartResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const refreshCart = useCallback(async () => {
    if (!cartService.hasIdentity()) {
      setCart(null);
      return;
    }
    setIsLoading(true);
    try {
      const data = await cartService.getCart();
      setCart(data);
    } catch {
      setCart(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthLoading) return;
    let ignore = false;

    const syncCart = async () => {
      await Promise.resolve();
      if (ignore) return;

      const guestToken = cartService.getGuestToken();
      if (isAuthenticated && guestToken) {
        setIsLoading(true);
        try {
          const merged = await cartService.mergeGuestCart(guestToken);
          if (!ignore) setCart(merged);
        } catch {
          if (!ignore) {
            try {
              const current = await cartService.getCart();
              if (!ignore) setCart(current);
            } catch {
              if (!ignore) setCart(null);
            }
          }
        } finally {
          if (!ignore) setIsLoading(false);
        }
        return;
      }

      if (!cartService.hasIdentity()) {
        if (!ignore) setCart(null);
        return;
      }

      setIsLoading(true);
      try {
        const data = await cartService.getCart();
        if (!ignore) setCart(data);
      } catch {
        if (!ignore) setCart(null);
      } finally {
        if (!ignore) setIsLoading(false);
      }
    };

    syncCart();
    return () => {
      ignore = true;
    };
  }, [isAuthenticated, isAuthLoading]);

  const addItem = useCallback(async (payload: CartItemCreatePayload) => {
    const updated = await cartService.addItem(payload);
    setCart(updated);
    return updated;
  }, []);

  const updateItem = useCallback(async (itemId: number, payload: CartItemUpdatePayload) => {
    const updated = await cartService.updateItem(itemId, payload);
    setCart(updated);
    return updated;
  }, []);

  const removeItem = useCallback(async (itemId: number) => {
    const updated = await cartService.removeItem(itemId);
    setCart(updated);
    return updated;
  }, []);

  const clearCart = useCallback(async () => {
    const updated = await cartService.clearCart();
    setCart(updated);
    return updated;
  }, []);

  const checkout = useCallback(
    async (payload: CartCheckoutPayload) => {
      const order = await cartService.checkout(payload);
      await refreshCart();
      return order;
    },
    [refreshCart]
  );

  return (
    <CartContext.Provider
      value={{
        cart,
        isLoading,
        totalItems: cart?.total_items ?? 0,
        refreshCart,
        addItem,
        updateItem,
        removeItem,
        clearCart,
        checkout,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return ctx;
}
