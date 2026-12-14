"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useAuth } from "@/contexts/auth-context";
import { BrandLogo } from "@/components/common/BrandLogo";
import { AdminSidebar } from "@/components/dashboard/AdminSidebar";

interface DashboardLayoutProps {
  children: React.ReactNode;
}

/**
 * Layout chuyên biệt dành riêng cho Phân hệ Quản trị Dashboard Control
 * Thiết kế theo bố cục quản trị kiểu WordPress (wp-admin):
 * - Thanh Admin Bar gọn nhẹ cố định ở trên cùng (h-12)
 * - Cột Menu điều hướng cố định bên trái (AdminSidebar) có thể thu gọn & hỗ trợ menu con
 * - Vùng nội dung làm việc rộng rãi bên phải
 */
export default function DashboardControlLayout({ children }: DashboardLayoutProps) {
  const { user, isAuthenticated, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="min-h-screen bg-stone-100 flex flex-col text-stone-900 font-sans">
      {/* 1. Thanh Admin Bar Trên Cùng (WordPress-style Admin Topbar) */}
      <header className="sticky top-0 z-40 h-12 bg-stone-950 text-white border-b border-stone-800 shadow-sm">
        <div className="h-full px-3 sm:px-4 flex items-center justify-between gap-3">
          {/* Cụm bên trái: Nút mở menu Mobile + Logo + Nút Xem Website */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 overflow-hidden">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Mở menu quản trị"
              aria-expanded={mobileMenuOpen}
              className="lg:hidden shrink-0 p-1.5 rounded-lg text-stone-300 hover:text-white hover:bg-stone-800 transition-colors cursor-pointer"
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M4 6h16M4 12h16M4 18h16" strokeLinecap="round" />
              </svg>
            </button>

            <BrandLogo size="sm" variant="admin" href="/dashboard_control" className="min-w-0 shrink" />

            <Link
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-stone-300 hover:text-white bg-stone-900 hover:bg-stone-800 rounded-lg transition-colors border border-stone-800"
              title="Mở giao diện website bán lẻ của khách hàng trong tab mới"
            >
              <span>Xem Website</span>
              <span className="text-amber-400 text-xs">↗</span>
            </Link>
          </div>

          {/* Cụm bên phải: Xem Website (Mobile) + Tài khoản + Đăng xuất */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <Link
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              className="sm:hidden inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-stone-300 hover:text-white bg-stone-900 rounded-lg border border-stone-800"
              title="Mở trang bán hàng"
            >
              <span>Web</span>
              <span className="text-amber-400">↗</span>
            </Link>

            {isAuthenticated && (
              <div className="flex items-center gap-2 pl-2 sm:pl-3 border-l border-stone-800">
                <div className="hidden sm:flex items-center gap-2 text-right">
                  <div className="flex flex-col">
                    <span className="text-xs font-bold text-stone-100 max-w-[140px] truncate leading-tight">
                      {user?.username || user?.email}
                    </span>
                    <span className="text-[10px] text-amber-400 font-extrabold uppercase tracking-wide leading-tight">
                      {user?.roles?.includes("ROLE_ADMIN") ? "👑 ADMIN" : "⭐ STAFF"}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={logout}
                  className="px-2.5 py-1 text-xs font-medium bg-rose-950/50 hover:bg-rose-900/70 text-rose-200 hover:text-white rounded-lg transition-colors border border-rose-900/50 cursor-pointer flex items-center gap-1"
                  title="Đăng xuất khỏi tài khoản"
                >
                  <span aria-hidden="true">🚪</span>
                  <span className="hidden sm:inline">Đăng xuất</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* 2. Bố Cục 2 Cột: Cột Menu Trái + Vùng Nội Dung Chính */}
      <div className="flex-1 flex min-w-0">
        <AdminSidebar
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />

        <div className="flex-1 min-w-0 flex flex-col">
          {children}
        </div>
      </div>
    </div>
  );
}
