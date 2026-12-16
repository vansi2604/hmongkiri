import { apiClient } from '@/lib/api-client';
import type { Product } from '@/types/product';
import type {
  Promotion,
  PromotionCreatePayload,
  PromotionPreviewResponse,
  PromotionUpdatePayload,
} from '@/types/promotion';

export interface PromotionListParams {
  promo_type?: string;
  status?: string;
  search?: string;
  skip?: number;
  limit?: number;
}

export const promotionService = {
  async getActivePromotions(): Promise<Promotion[]> {
    const res = await apiClient.get<Promotion[]>('/promotions/active');
    return res.data || [];
  },

  async getPromotionProducts(promotionId: number, skip = 0, limit = 50): Promise<Product[]> {
    const res = await apiClient.get<Product[]>(`/promotions/${promotionId}/products`, {
      params: { skip, limit },
    });
    return res.data || [];
  },

  async getPromotions(params?: PromotionListParams): Promise<Promotion[]> {
    const res = await apiClient.get<Promotion[]>('/promotions/', {
      params: {
        ...(params?.promo_type ? { promo_type: params.promo_type } : {}),
        ...(params?.status ? { status: params.status } : {}),
        ...(params?.search?.trim() ? { search: params.search.trim() } : {}),
        skip: params?.skip ?? 0,
        limit: params?.limit ?? 50,
      },
    });
    return res.data || [];
  },

  async getPromotionById(id: number): Promise<Promotion> {
    const res = await apiClient.get<Promotion>(`/promotions/${id}`);
    return res.data;
  },

  async createPromotion(payload: PromotionCreatePayload): Promise<Promotion> {
    const res = await apiClient.post<Promotion>('/promotions/', payload);
    return res.data;
  },

  async updatePromotion(id: number, payload: PromotionUpdatePayload): Promise<Promotion> {
    const res = await apiClient.put<Promotion>(`/promotions/${id}`, payload);
    return res.data;
  },

  async togglePromotion(id: number): Promise<Promotion> {
    const res = await apiClient.patch<Promotion>(`/promotions/${id}/toggle`);
    return res.data;
  },

  async deletePromotion(id: number): Promise<void> {
    await apiClient.delete(`/promotions/${id}`);
  },

  async previewProductPricing(productId: number): Promise<PromotionPreviewResponse> {
    const res = await apiClient.post<PromotionPreviewResponse>('/promotions/preview-price', {
      product_id: productId,
    });
    return res.data;
  },
};
