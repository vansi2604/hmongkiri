"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { MobileBottomBar } from "@/components/common/MobileBottomBar";
import { useSettings } from "@/contexts/settings-context";

interface StorefrontLayoutProps {
  children: React.ReactNode;
}

/**
 * Shell bọc giao diện bán lẻ cho khách hàng.
 * - Tự động ẩn Navbar bán lẻ, Footer, MobileBottomBar khi vào /dashboard_control hoặc /admin.
 * - Khi Admin bật `maintenanceMode` trong site_settings, hiển thị trang thông báo bảo trì cho khách hàng
 *   nhưng vẫn giữ truy cập vào /login, /dashboard_control, /admin để Admin chủ động quản lý.
 */
export function StorefrontLayout({ children }: StorefrontLayoutProps) {
  const pathname = usePathname();
  const { settings, isLoaded } = useSettings();

  const isBackoffice =
    pathname?.startsWith("/dashboard_control") ||
    pathname?.startsWith("/admin");

  const isAuthBypassRoute = pathname === "/login" || pathname?.startsWith("/login/");

  if (isBackoffice) {
    return <main className="flex-1 flex flex-col">{children}</main>;
  }

  if (isLoaded && settings.maintenanceMode && !isAuthBypassRoute) {
    return (
      <main className="flex-1 min-h-screen bg-stone-950 text-stone-100 flex items-center justify-center px-4 py-12">
        <div className="max-w-lg w-full rounded-3xl bg-stone-900 border border-stone-800 p-8 text-center shadow-2xl space-y-5">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-3xl">
            🛠️
          </div>
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-widest text-amber-400">
              {settings.storeName}
            </p>
            <h1 className="text-2xl sm:text-3xl font-serif font-black text-white">
              Hệ thống đang bảo trì nâng cấp
            </h1>
            <p className="text-sm text-stone-300 leading-relaxed">
              Cửa hàng tạm ngừng tiếp nhận truy cập trực tuyến để bảo trì và cập nhật sản phẩm mới.
              Quý khách vui lòng quay lại sau ít phút.
            </p>
          </div>

          <div className="rounded-2xl bg-stone-950/70 border border-stone-800 p-4 text-xs text-stone-300 space-y-1.5">
            <p>
              <span className="text-stone-400">Hotline hỗ trợ:</span>{" "}
              <strong className="text-amber-400">{settings.hotline}</strong>
            </p>
            <p>
              <span className="text-stone-400">Địa chỉ xưởng:</span>{" "}
              <span>{settings.address}</span>
            </p>
          </div>

          <div className="pt-2">
            <Link
              href="/login"
              className="inline-flex items-center justify-center px-4 py-2 rounded-xl border border-stone-700 text-xs font-semibold text-stone-300 hover:text-white hover:border-stone-500 transition-colors"
            >
              Đăng nhập Quản trị viên
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <>
      <Navbar />
      <div className="flex-1">{children}</div>
      <Footer />
      <MobileBottomBar />
    </>
  );
}

export default StorefrontLayout;
