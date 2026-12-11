"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
  ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import {
  SiteSettings,
  DEFAULT_SITE_SETTINGS,
  SITE_SETTINGS_CHANNEL_NAME,
  readStoredSiteSettings,
  writeStoredSiteSettings,
  clearStoredSiteSettings,
  mergeSiteSettings,
  resolveSiteImageUrl,
} from "@/config/site-settings";
import { siteSettingsService } from "@/services/site-settings.service";

interface SettingsContextType {
  settings: SiteSettings;
  isLoaded: boolean;
  isRefreshing: boolean;
  lastSyncedAt: string | null;
  refreshSettings: () => Promise<SiteSettings>;
  applyLocalSettings: (next: SiteSettings) => void;
  updateSettings: (partial: Partial<SiteSettings>) => void;
  resetSettings: () => void;
}

const SettingsContext = createContext<SettingsContextType | undefined>(undefined);
const PASSIVE_REFRESH_COOLDOWN_MS = 3000;

interface SettingsProviderProps {
  children: ReactNode;
  initialSettings?: SiteSettings;
}

export function SettingsProvider({ children, initialSettings }: SettingsProviderProps) {
  const pathname = usePathname();
  const [settings, setSettings] = useState<SiteSettings>(
    initialSettings ? mergeSiteSettings(initialSettings) : DEFAULT_SITE_SETTINGS
  );
  const [isLoaded, setIsLoaded] = useState(Boolean(initialSettings));
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const prevWebsiteNameRef = useRef<string>(DEFAULT_SITE_SETTINGS.websiteName);
  const refreshPromiseRef = useRef<Promise<SiteSettings> | null>(null);
  const lastRefreshAtRef = useRef<number>(0);

  const broadcastSync = useCallback((nextSettings: SiteSettings) => {
    if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") {
      return;
    }
    try {
      const channel = new BroadcastChannel(SITE_SETTINGS_CHANNEL_NAME);
      channel.postMessage({ type: "SETTINGS_APPLIED", settings: nextSettings });
      channel.close();
    } catch {
      // Bỏ qua nếu trình duyệt không hỗ trợ BroadcastChannel
    }
  }, []);

  const refreshSettings = useCallback(async (): Promise<SiteSettings> => {
    if (refreshPromiseRef.current) {
      return refreshPromiseRef.current;
    }

    const requestPromise = (async () => {
      setIsRefreshing(true);
      lastRefreshAtRef.current = Date.now();
      try {
        const publicData = await siteSettingsService.getPublic();
        const merged = mergeSiteSettings(publicData.settings);
        setSettings(merged);
        writeStoredSiteSettings(merged);
        setLastSyncedAt(publicData.updated_at || new Date().toISOString());
        return merged;
      } catch {
        const fallback = readStoredSiteSettings();
        setSettings(fallback);
        return fallback;
      } finally {
        setIsRefreshing(false);
        setIsLoaded(true);
        refreshPromiseRef.current = null;
      }
    })();

    refreshPromiseRef.current = requestPromise;
    return requestPromise;
  }, []);

  useEffect(() => {
    let ignore = false;

    const initialize = async () => {
      await Promise.resolve();
      if (ignore) return;

      // Đọc nhanh cache local để tránh giật giao diện trước khi nhận cấu hình mới từ DB
      const cached = readStoredSiteSettings();
      setSettings(cached);

      try {
        const publicData = await siteSettingsService.getPublic();
        if (ignore) return;
        const merged = mergeSiteSettings(publicData.settings);
        setSettings(merged);
        writeStoredSiteSettings(merged);
        setLastSyncedAt(publicData.updated_at || new Date().toISOString());
      } catch {
        // Nếu Backend chưa sẵn sàng, giữ nguyên cache hoặc mặc định
      } finally {
        if (!ignore) {
          setIsLoaded(true);
        }
      }
    };

    initialize();

    const syncFromStorage = () => {
      if (!ignore) {
        setSettings(readStoredSiteSettings());
      }
    };

    const handleFocusOrVisible = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - lastRefreshAtRef.current < PASSIVE_REFRESH_COOLDOWN_MS) {
        return;
      }
      void refreshSettings();
    };

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      try {
        channel = new BroadcastChannel(SITE_SETTINGS_CHANNEL_NAME);
        channel.onmessage = (event: MessageEvent<{ type?: string; settings?: SiteSettings }>) => {
          if (ignore) return;
          if (event.data?.type === "SETTINGS_APPLIED" && event.data.settings) {
            const merged = mergeSiteSettings(event.data.settings);
            setSettings(merged);
            writeStoredSiteSettings(merged);
          } else {
            void refreshSettings();
          }
        };
      } catch {
        channel = null;
      }
    }

    window.addEventListener("storage", syncFromStorage);
    window.addEventListener("focus", handleFocusOrVisible);
    document.addEventListener("visibilitychange", handleFocusOrVisible);

    return () => {
      ignore = true;
      window.removeEventListener("storage", syncFromStorage);
      window.removeEventListener("focus", handleFocusOrVisible);
      document.removeEventListener("visibilitychange", handleFocusOrVisible);
      channel?.close();
    };
  }, [refreshSettings]);

  const applyLocalSettings = useCallback(
    (next: SiteSettings) => {
      const normalized = mergeSiteSettings(next);
      setSettings(normalized);
      writeStoredSiteSettings(normalized);
      setLastSyncedAt(new Date().toISOString());
      broadcastSync(normalized);
    },
    [broadcastSync]
  );

  const updateSettings = useCallback(
    (partial: Partial<SiteSettings>) => {
      setSettings((prev) => {
        const next = mergeSiteSettings({ ...prev, ...partial });
        writeStoredSiteSettings(next);
        broadcastSync(next);
        return next;
      });
    },
    [broadcastSync]
  );

  const resetSettings = useCallback(() => {
    clearStoredSiteSettings();
    setSettings(DEFAULT_SITE_SETTINGS);
    broadcastSync(DEFAULT_SITE_SETTINGS);
  }, [broadcastSync]);

  // Đồng bộ Favicon động lên <head> khi cài đặt thay đổi
  useEffect(() => {
    if (!isLoaded || typeof document === "undefined") return;
    const resolvedFavicon = resolveSiteImageUrl(
      settings.faviconUrl,
      DEFAULT_SITE_SETTINGS.faviconUrl
    );
    if (!resolvedFavicon) return;

    const rels = ["icon", "shortcut icon", "apple-touch-icon"];
    rels.forEach((rel) => {
      const existing = document.querySelectorAll<HTMLLinkElement>(`link[rel="${rel}"]`);
      if (existing.length === 0) {
        const link = document.createElement("link");
        link.rel = rel;
        link.href = resolvedFavicon;
        document.head.appendChild(link);
      } else {
        existing.forEach((link) => {
          if (link.getAttribute("href") !== resolvedFavicon) {
            link.setAttribute("href", resolvedFavicon);
          }
        });
      }
    });
  }, [isLoaded, settings.faviconUrl]);

  // Đồng bộ Website name lên tiêu đề tab trình duyệt
  useEffect(() => {
    if (!isLoaded || typeof document === "undefined") return;
    const nextName = settings.websiteName.trim() || DEFAULT_SITE_SETTINGS.websiteName;
    const prevName = prevWebsiteNameRef.current;
    const currentTitle = document.title;

    if (prevName && currentTitle.includes(prevName)) {
      document.title = currentTitle.split(prevName).join(nextName);
    } else if (currentTitle.includes(DEFAULT_SITE_SETTINGS.websiteName)) {
      document.title = currentTitle
        .split(DEFAULT_SITE_SETTINGS.websiteName)
        .join(nextName);
    } else if (!currentTitle.includes(nextName)) {
      document.title = currentTitle ? `${nextName} | ${currentTitle}` : nextName;
    }

    prevWebsiteNameRef.current = nextName;
  }, [isLoaded, settings.websiteName, pathname]);

  const contextValue = useMemo<SettingsContextType>(
    () => ({
      settings,
      isLoaded,
      isRefreshing,
      lastSyncedAt,
      refreshSettings,
      applyLocalSettings,
      updateSettings,
      resetSettings,
    }),
    [
      settings,
      isLoaded,
      isRefreshing,
      lastSyncedAt,
      refreshSettings,
      applyLocalSettings,
      updateSettings,
      resetSettings,
    ]
  );

  return (
    <SettingsContext.Provider value={contextValue}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings(): SettingsContextType {
  const context = useContext(SettingsContext);
  if (!context) {
    throw new Error("useSettings must be used within a SettingsProvider");
  }
  return context;
}
