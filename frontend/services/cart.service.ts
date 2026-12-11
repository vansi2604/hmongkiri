import { apiClient } from '@/lib/api-client';
import type {
  CartCheckoutPayload,
  CartItemCreatePayload,
  CartItemUpdatePayload,
  CartResponse,
} from '@/types/cart';
import type { OrderResponse } from '@/types/order';

const GUEST_CART_TOKEN_KEY = 'hmong_guest_cart_token';

function getStoredGuestToken(): string | null {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem(GUEST_CART_TOKEN_KEY);
  return raw && raw.trim() ? raw.trim() : null;
}

function setStoredGuestToken(token: string | null | undefined): void {
  if (typeof window === 'undefined') return;
  if (token && token.trim()) {
    localStorage.setItem(GUEST_CART_TOKEN_KEY, token.trim());
  }
}

function clearStoredGuestToken(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(GUEST_CART_TOKEN_KEY);
}

function buildGuestHeaders(): Record<string, string> {
  if (typeof window !== 'undefined' && localStorage.getItem('access_token')) {
    return {};
  }
  const guestToken = getStoredGuestToken();
  return guestToken ? { 'X-Cart-Token': guestToken } : {};
}

export const cartService = {
  getGuestToken: getStoredGuestToken,
  clearGuestToken: clearStoredGuestToken,

  hasIdentity(): boolean {
    if (typeof window === 'undefined') return false;
    return Boolean(localStorage.getItem('access_token') || getStoredGuestToken());
  },

  async getCart(): Promise<CartResponse> {
    const res = await apiClient.get<CartResponse>('/cart/', {
      headers: buildGuestHeaders(),
    });
    if (res.data?.guest_token) {
      setStoredGuestToken(res.data.guest_token);
    }
    return res.data;
  },

  async addItem(payload: CartItemCreatePayload): Promise<CartResponse> {
    const res = await apiClient.post<CartResponse>('/cart/items', payload, {
      headers: buildGuestHeaders(),
    });
    const headerToken = res.headers.get('X-Cart-Token');
    setStoredGuestToken(res.data?.guest_token || headerToken);
    return res.data;
  },

  async updateItem(itemId: number, payload: CartItemUpdatePayload): Promise<CartResponse> {
    const res = await apiClient.patch<CartResponse>(`/cart/items/${itemId}`, payload, {
      headers: buildGuestHeaders(),
    });
    return res.data;
  },

  async removeItem(itemId: number): Promise<CartResponse> {
    const res = await apiClient.delete<CartResponse>(`/cart/items/${itemId}`, {
      headers: buildGuestHeaders(),
    });
    return res.data;
  },

  async clearCart(): Promise<CartResponse> {
    const res = await apiClient.delete<CartResponse>('/cart/', {
      headers: buildGuestHeaders(),
    });
    return res.data;
  },

  async mergeGuestCart(guestToken?: string | null): Promise<CartResponse> {
    const tokenToMerge = (guestToken ?? getStoredGuestToken()) || undefined;
    const res = await apiClient.post<CartResponse>(
      '/cart/merge',
      { guest_token: tokenToMerge },
      tokenToMerge ? { headers: { 'X-Cart-Token': tokenToMerge } } : undefined
    );
    clearStoredGuestToken();
    return res.data;
  },

  async checkout(payload: CartCheckoutPayload): Promise<OrderResponse> {
    const res = await apiClient.post<OrderResponse>('/cart/checkout', payload, {
      headers: buildGuestHeaders(),
    });
    return res.data;
  },
};

export default cartService;
