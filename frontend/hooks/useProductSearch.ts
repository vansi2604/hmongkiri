"use client";

import { useState, useEffect, useRef } from "react";
import { productService } from "@/services/product.service";
import type { Product } from "@/types/product";

interface UseProductSearchOptions {
  minLength?: number;
  debounceMs?: number;
  limit?: number;
}

/**
 * Hook tìm kiếm sản phẩm với debounce, cache in-memory và chống race condition.
 */
export function useProductSearch(
  query: string,
  options: UseProductSearchOptions = {}
) {
  const { minLength = 2, debounceMs = 300, limit = 6 } = options;
  const trimmed = query.trim();
  const normalizedKey = trimmed.toLowerCase();
  const isQueryValid = trimmed.length >= minLength;

  const [results, setResults] = useState<Product[]>([]);
  const [settledKey, setSettledKey] = useState<string>("");
  const [hasError, setHasError] = useState<boolean>(false);
  const cacheRef = useRef<Map<string, Product[]>>(new Map());

  useEffect(() => {
    if (!isQueryValid) {
      return;
    }

    let ignore = false;
    const cached = cacheRef.current.get(normalizedKey);

    const timer = setTimeout(
      async () => {
        if (ignore) return;

        if (cached) {
          setResults(cached);
          setHasError(false);
          setSettledKey(normalizedKey);
          return;
        }

        try {
          const data = await productService.getProducts({
            search: trimmed,
            limit,
            is_active: true,
          });
          if (!ignore) {
            cacheRef.current.set(normalizedKey, data);
            setResults(data);
            setHasError(false);
            setSettledKey(normalizedKey);
          }
        } catch {
          if (!ignore) {
            setResults([]);
            setHasError(true);
            setSettledKey(normalizedKey);
          }
        }
      },
      cached ? 0 : debounceMs
    );

    return () => {
      ignore = true;
      clearTimeout(timer);
    };
  }, [isQueryValid, normalizedKey, trimmed, debounceMs, limit]);

  return {
    results: isQueryValid && settledKey === normalizedKey ? results : [],
    isLoading: isQueryValid && settledKey !== normalizedKey,
    hasError: isQueryValid && settledKey === normalizedKey && hasError,
    isQueryValid,
  };
}
