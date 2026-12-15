import type { TokenResponse } from '@/types/api';

const normalizeApiUrl = (rawUrl: string): string => {
  const cleaned = rawUrl.trim().replace(/\/+$/, '');
  return cleaned.endsWith('/api/v1') ? cleaned : `${cleaned}/api/v1`;
};

const getBaseApiUrl = (): string => {
  const envUrl = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000/api/v1';
  return normalizeApiUrl(envUrl);
};

/**
 * Dùng INTERNAL_API_URL (ví dụ http://backend:8000/api/v1) khi SSR chạy trong Docker,
 * còn trên trình duyệt luôn dùng NEXT_PUBLIC_API_URL.
 */
const getRequestApiBaseUrl = (): string => {
  if (typeof window === 'undefined' && process.env.INTERNAL_API_URL) {
    return normalizeApiUrl(process.env.INTERNAL_API_URL);
  }
  return API_BASE_URL;
};

const getBackendServerUrl = (): string => {
  if (process.env.NEXT_PUBLIC_BASE_URL) {
    return process.env.NEXT_PUBLIC_BASE_URL.trim().replace(/\/+$/, '');
  }
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL.trim().replace(/\/api\/v1\/?$/, '').replace(/\/+$/, '');
  }
  return 'http://127.0.0.1:8000';
};

/**
 * Base URL cho Backend FastAPI
 */
export const API_BASE_URL = getBaseApiUrl();

/**
 * Base URL tĩnh cho static uploads (hình ảnh, video)
 */
export const BACKEND_SERVER_URL = getBackendServerUrl();

/**
 * Helper hàm nối URL hình ảnh từ API tương đối (/uploads/...) thành URL tuyệt đối
 */
export function getImageUrl(path?: string | null): string {
  if (!path) return '';
  if (path.startsWith('http://') || path.startsWith('https://')) {
    return path;
  }
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${BACKEND_SERVER_URL}${cleanPath}`;
}

export interface RequestOptions extends RequestInit {
  params?: Record<string, string | number | boolean | undefined | null>;
  headers?: Record<string, string>;
  _retry?: boolean;
}

export interface ApiResponse<T = unknown> {
  data: T;
  status: number;
  statusText: string;
  headers: Headers;
}

/**
 * Lớp lỗi chuẩn tương thích cấu trúc AxiosError
 */
export class ApiError<T = unknown> extends Error {
  response?: {
    data: T;
    status: number;
    statusText: string;
    headers: Headers;
  };
  config?: RequestOptions;

  constructor(
    message: string,
    response?: { data: T; status: number; statusText: string; headers: Headers },
    config?: RequestOptions
  ) {
    super(message);
    this.name = 'ApiError';
    this.response = response;
    this.config = config;
  }
}

// Trạng thái refresh token để tránh refresh nhiều lần đồng thời
let isRefreshing = false;
let refreshSubscribers: Array<{
  resolve: (token: string) => void;
  reject: (err: unknown) => void;
}> = [];

const subscribeTokenRefresh = (
  resolve: (token: string) => void,
  reject: (err: unknown) => void
) => {
  refreshSubscribers.push({ resolve, reject });
};

const onRefreshed = (token: string) => {
  refreshSubscribers.forEach((sub) => sub.resolve(token));
  refreshSubscribers = [];
};

const onRefreshFailed = (err: unknown) => {
  refreshSubscribers.forEach((sub) => sub.reject(err));
  refreshSubscribers = [];
};

const refreshAccessTokenWithLock = async (): Promise<string> => {
  if (isRefreshing) {
    return new Promise<string>((resolve, reject) => {
      subscribeTokenRefresh(resolve, reject);
    });
  }

  isRefreshing = true;
  try {
    const refreshToken =
      typeof window !== 'undefined' ? localStorage.getItem('refresh_token') : null;

    if (!refreshToken) {
      throw new Error('No refresh token available');
    }

    const refreshRes = await fetch(`${API_BASE_URL}/auth/refresh-token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });

    if (!refreshRes.ok) {
      throw new Error('Refresh token expired');
    }

    const tokenData = (await refreshRes.json()) as TokenResponse;
    if (typeof window !== 'undefined') {
      localStorage.setItem('access_token', tokenData.access_token);
      if (tokenData.refresh_token) {
        localStorage.setItem('refresh_token', tokenData.refresh_token);
      }
    }

    onRefreshed(tokenData.access_token);
    return tokenData.access_token;
  } catch (refreshErr) {
    onRefreshFailed(refreshErr);

    if (typeof window !== 'undefined') {
      localStorage.removeItem('access_token');
      localStorage.removeItem('refresh_token');
      const publicPaths = ['/', '/login', '/register', '/tracking', '/products', '/tailors', '/rentals'];
      const currentPath = window.location.pathname;
      if (!publicPaths.some((p) => currentPath === p || currentPath.startsWith('/products/'))) {
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.href = `/login?redirect=${encodeURIComponent(currentPath)}`;
      }
    }

    throw refreshErr;
  } finally {
    isRefreshing = false;
  }
};

const parseXhrHeaders = (rawHeaders: string): Headers => {
  const headers = new Headers();
  rawHeaders
    .trim()
    .split(/[\r\n]+/)
    .forEach((line) => {
      const idx = line.indexOf(':');
      if (idx > 0) {
        const key = line.slice(0, idx).trim();
        const val = line.slice(idx + 1).trim();
        headers.append(key, val);
      }
    });
  return headers;
};

/**
 * Hàm gọi API gốc với xử lý Bearer Token & Tự động Refresh Token khi 401
 */
async function baseFetch<T>(
  url: string,
  options: RequestOptions = {}
): Promise<ApiResponse<T>> {
  // 1. Chuẩn bị full URL và query params
  const requestBaseUrl = getRequestApiBaseUrl();
  const fullUrl = new URL(
    url.startsWith('http') ? url : `${requestBaseUrl}${url.startsWith('/') ? url : `/${url}`}`
  );

  if (options.params) {
    Object.entries(options.params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        fullUrl.searchParams.append(key, String(value));
      }
    });
  }

  // 2. Chuẩn bị headers
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(options.headers || {}),
  };

  // Tự động gắn Bearer Token nếu có trong localStorage
  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('access_token');
    if (token && !headers['Authorization']) {
      headers['Authorization'] = `Bearer ${token}`;
    }
  }

  // Nếu body không phải FormData thì mặc định là JSON
  if (options.body && !(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  try {
    const response = await fetch(fullUrl.toString(), {
      ...options,
      headers,
    });

    let data: T;
    const contentType = response.headers.get('content-type');
    if (response.status === 204 || response.status === 205) {
      data = undefined as unknown as T;
    } else {
      const rawText = await response.text();
      if (!rawText.trim()) {
        data = undefined as unknown as T;
      } else if (contentType && contentType.includes('application/json')) {
        data = JSON.parse(rawText) as T;
      } else {
        data = rawText as unknown as T;
      }
    }

    // 3. Nếu HTTP thành công (200 - 299)
    if (response.ok) {
      return {
        data,
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
      };
    }

    // 4. Nếu bị lỗi 401 Unauthorized -> Thực hiện Refresh Token
    if (response.status === 401 && !options._retry && !url.includes('/auth/refresh-token') && !url.includes('/auth/login')) {
      try {
        const newToken = await refreshAccessTokenWithLock();
        headers['Authorization'] = `Bearer ${newToken}`;
        return baseFetch<T>(url, { ...options, _retry: true, headers });
      } catch {
        throw new ApiError(
          'Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.',
          { data, status: response.status, statusText: response.statusText, headers: response.headers },
          options
        );
      }
    }

    // Ném lỗi ApiError
    throw new ApiError(
      (data as { message?: string })?.message || `HTTP ${response.status}: ${response.statusText}`,
      { data, status: response.status, statusText: response.statusText, headers: response.headers },
      options
    );
  } catch (err) {
    if (err instanceof ApiError) {
      throw err;
    }
    throw new ApiError(
      err instanceof Error ? err.message : 'Lỗi kết nối máy chủ',
      undefined,
      options
    );
  }
}

/**
 * Upload FormData qua XMLHttpRequest có theo dõi tiến trình % và dùng chung cơ chế Refresh Token khi 401
 */
async function uploadWithProgress<T>(
  url: string,
  formData: FormData,
  onProgress?: (percent: number) => void,
  config: RequestOptions = {}
): Promise<ApiResponse<T>> {
  if (typeof window === 'undefined') {
    return baseFetch<T>(url, { method: 'POST', body: formData, ...config });
  }

  const requestBaseUrl = getRequestApiBaseUrl();
  const fullUrl = new URL(
    url.startsWith('http') ? url : `${requestBaseUrl}${url.startsWith('/') ? url : `/${url}`}`
  );
  if (config.params) {
    Object.entries(config.params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        fullUrl.searchParams.append(key, String(value));
      }
    });
  }

  const executeXhr = (tokenOverride?: string): Promise<ApiResponse<T>> =>
    new Promise<ApiResponse<T>>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', fullUrl.toString());

      const headers: Record<string, string> = {
        Accept: 'application/json',
        ...(config.headers || {}),
      };
      const token = tokenOverride ?? localStorage.getItem('access_token');
      if (token && !headers['Authorization']) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      Object.entries(headers).forEach(([k, v]) => {
        xhr.setRequestHeader(k, v);
      });

      if (onProgress) {
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable) {
            onProgress(Math.round((event.loaded * 100) / event.total));
          }
        };
      }

      xhr.onload = () => {
        const resHeaders = parseXhrHeaders(xhr.getAllResponseHeaders());
        const contentType = resHeaders.get('content-type') || '';
        let parsedData: unknown = undefined;
        const rawText = xhr.responseText || '';
        if (rawText.trim()) {
          if (contentType.includes('application/json')) {
            try {
              parsedData = JSON.parse(rawText);
            } catch {
              parsedData = rawText;
            }
          } else {
            try {
              parsedData = JSON.parse(rawText);
            } catch {
              parsedData = rawText;
            }
          }
        }

        if (xhr.status >= 200 && xhr.status < 300) {
          resolve({
            data: parsedData as T,
            status: xhr.status,
            statusText: xhr.statusText,
            headers: resHeaders,
          });
          return;
        }

        reject(
          new ApiError(
            (parsedData as { message?: string })?.message ||
              `HTTP ${xhr.status}: ${xhr.statusText || 'Tải lên thất bại'}`,
            {
              data: parsedData,
              status: xhr.status,
              statusText: xhr.statusText,
              headers: resHeaders,
            },
            config
          )
        );
      };

      xhr.onerror = () => {
        reject(new ApiError('Mất kết nối mạng khi tải lên tệp tin.', undefined, config));
      };

      xhr.send(formData);
    });

  try {
    return await executeXhr();
  } catch (err) {
    if (
      err instanceof ApiError &&
      err.response?.status === 401 &&
      !config._retry
    ) {
      try {
        const newToken = await refreshAccessTokenWithLock();
        return await uploadWithProgress<T>(url, formData, onProgress, {
          ...config,
          _retry: true,
          headers: {
            ...(config.headers || {}),
            Authorization: `Bearer ${newToken}`,
          },
        });
      } catch {
        throw new ApiError(
          'Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.',
          err.response,
          config
        );
      }
    }
    throw err;
  }
}

/**
 * Tải Blob từ endpoint cần xác thực (vd biên lai riêng tư) kèm tự động Refresh Token khi 401
 */
async function fetchProtectedBlob(url: string, config: RequestOptions = {}): Promise<Blob> {
  const targetUrl = url.startsWith('http') ? url : getImageUrl(url);
  const headers: Record<string, string> = {
    ...(config.headers || {}),
  };
  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('access_token');
    if (token && !headers['Authorization']) {
      headers['Authorization'] = `Bearer ${token}`;
    }
  }

  const response = await fetch(targetUrl, {
    ...config,
    method: 'GET',
    headers,
  });

  if (response.ok) {
    return response.blob();
  }

  if (response.status === 401 && !config._retry) {
    try {
      const newToken = await refreshAccessTokenWithLock();
      return fetchProtectedBlob(url, {
        ...config,
        _retry: true,
        headers: {
          ...(config.headers || {}),
          Authorization: `Bearer ${newToken}`,
        },
      });
    } catch {
      throw new ApiError(
        'Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.',
        { data: undefined, status: response.status, statusText: response.statusText, headers: response.headers },
        config
      );
    }
  }

  throw new ApiError(
    `Không thể tải tệp được bảo vệ (HTTP ${response.status})`,
    { data: undefined, status: response.status, statusText: response.statusText, headers: response.headers },
    config
  );
}

/**
 * Object apiClient chuẩn hóa (Zero-dependency, tương thích chuẩn Axios API)
 */
export const apiClient = {
  get<T>(url: string, config?: RequestOptions) {
    return baseFetch<T>(url, { method: 'GET', ...config });
  },

  post<T>(url: string, data?: unknown, config?: RequestOptions) {
    const isFormData = typeof FormData !== 'undefined' && data instanceof FormData;
    return baseFetch<T>(url, {
      method: 'POST',
      body: isFormData ? (data as FormData) : JSON.stringify(data),
      ...config,
    });
  },

  upload<T>(
    url: string,
    formData: FormData,
    onProgress?: (percent: number) => void,
    config?: RequestOptions
  ) {
    return uploadWithProgress<T>(url, formData, onProgress, config);
  },

  fetchBlob(url: string, config?: RequestOptions) {
    return fetchProtectedBlob(url, config);
  },

  put<T>(url: string, data?: unknown, config?: RequestOptions) {
    const isFormData = typeof FormData !== 'undefined' && data instanceof FormData;
    return baseFetch<T>(url, {
      method: 'PUT',
      body: isFormData ? (data as FormData) : JSON.stringify(data),
      ...config,
    });
  },

  patch<T>(url: string, data?: unknown, config?: RequestOptions) {
    const isFormData = typeof FormData !== 'undefined' && data instanceof FormData;
    return baseFetch<T>(url, {
      method: 'PATCH',
      body: isFormData ? (data as FormData) : JSON.stringify(data),
      ...config,
    });
  },

  delete<T>(url: string, config?: RequestOptions) {
    return baseFetch<T>(url, { method: 'DELETE', ...config });
  },
};

export default apiClient;
