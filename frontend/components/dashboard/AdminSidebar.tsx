"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

interface SubMenuItem {
  href: string;
  label: string;
  matchPrefixes?: string[];
}

interface MenuItem {
  id: string;
  href: string;
  label: string;
  icon: React.ReactNode;
  exact?: boolean;
  matchPrefixes?: string[];
  children?: SubMenuItem[];
}

interface MenuGroup {
  id: string;
  title: string;
  items: MenuItem[];
}

const iconClass = "w-4 h-4 shrink-0";

const ADMIN_MENU_GROUPS: MenuGroup[] = [
  {
    id: "dashboard",
    title: "Bảng Tin",
    items: [
      {
        id: "overview",
        href: "/dashboard_control",
        label: "Tổng quan",
        exact: true,
        icon: (
          <svg className={iconClass} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="3" width="7" height="9" rx="1" />
            <rect x="14" y="3" width="7" height="5" rx="1" />
            <rect x="14" y="12" width="7" height="9" rx="1" />
            <rect x="3" y="16" width="7" height="5" rx="1" />
          </svg>
        ),
      },
      {
        id: "analytics",
        href: "/dashboard_control/analytics",
        label: "Thống kê",
        matchPrefixes: ["/dashboard_control/analytics"],
        icon: (
          <svg className={iconClass} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 3v18h18" />
            <path d="m19 9-5 5-4-4-3 3" />
          </svg>
        ),
      },
    ],
  },
  {
    id: "commerce",
    title: "Bán Hàng & Kho",
    items: [
      {
        id: "orders",
        href: "/dashboard_control/orders",
        label: "Đơn hàng",
        matchPrefixes: ["/dashboard_control/orders"],
        icon: (
          <svg className={iconClass} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
            <path d="m3.3 7 8.7 5 8.7-5" />
            <path d="M12 22V12" />
          </svg>
        ),
      },
      {
        id: "products",
        href: "/dashboard_control/products",
        label: "Sản phẩm",
        matchPrefixes: [
          "/dashboard_control/products",
          "/dashboard_control/products-inactive",
          "/dashboard_control/categories",
        ],
        icon: (
          <svg className={iconClass} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
            <path d="M3 6h18" />
            <path d="M16 10a4 4 0 0 1-8 0" />
          </svg>
        ),
        children: [
          {
            href: "/dashboard_control/products",
            label: "Tất cả sản phẩm",
            matchPrefixes: ["/dashboard_control/products"],
          },
          {
            href: "/dashboard_control/products-inactive",
            label: "Sản phẩm tạm ẩn",
            matchPrefixes: ["/dashboard_control/products-inactive"],
          },
          {
            href: "/dashboard_control/categories",
            label: "Danh mục",
            matchPrefixes: ["/dashboard_control/categories"],
          },
        ],
      },
      {
        id: "promotions",
        href: "/dashboard_control/promotions",
        label: "Khuyến mãi & Giảm giá",
        matchPrefixes: ["/dashboard_control/promotions"],
        icon: (
          <svg className={iconClass} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 2H2v10l9.29 9.29c.94.94 2.48.94 3.42 0l6.58-6.58c.94-.94.94-2.48 0-3.42L12 2Z" />
            <path d="M7 7h.01" />
          </svg>
        ),
      },
      {
        id: "vouchers",
        href: "/dashboard_control/vouchers",
        label: "Mã giảm giá",
        matchPrefixes: ["/dashboard_control/vouchers"],
        icon: (
          <svg className={iconClass} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z" />
            <path d="M13 5v2" />
            <path d="M13 17v2" />
            <path d="M13 11v2" />
          </svg>
        ),
      },
    ],
  },
  {
    id: "services",
    title: "Dịch Vụ Thủ Công",
    items: [
      {
        id: "tailors",
        href: "/dashboard_control/tailors",
        label: "May đo riêng",
        matchPrefixes: ["/dashboard_control/tailors", "/admin/tailors"],
        icon: (
          <svg className={iconClass} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="6" cy="6" r="3" />
            <path d="M8.12 8.12 12 12" />
            <path d="M20 4 8.12 15.88" />
            <circle cx="6" cy="18" r="3" />
            <path d="M14.8 14.8 20 20" />
          </svg>
        ),
      },
      {
        id: "rentals",
        href: "/dashboard_control/rentals",
        label: "Cho thuê đồ",
        matchPrefixes: ["/dashboard_control/rentals"],
        icon: (
          <svg className={iconClass} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect width="18" height="18" x="3" y="4" rx="2" />
            <path d="M16 2v4" />
            <path d="M8 2v4" />
            <path d="M3 10h18" />
          </svg>
        ),
      },
    ],
  },
  {
    id: "system",
    title: "Nội Dung & Hệ Thống",
    items: [
      {
        id: "media",
        href: "/dashboard_control/media",
        label: "Thư viện Media",
        matchPrefixes: ["/dashboard_control/media"],
        icon: (
          <svg className={iconClass} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect width="18" height="18" x="3" y="3" rx="2" />
            <circle cx="9" cy="9" r="2" />
            <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
          </svg>
        ),
      },
      {
        id: "customers",
        href: "/dashboard_control/customers",
        label: "Khách hàng",
        matchPrefixes: ["/dashboard_control/customers"],
        icon: (
          <svg className={iconClass} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
            <path d="M16 3.13a4 4 0 0 1 0 7.75" />
          </svg>
        ),
      },
      {
        id: "settings",
        href: "/dashboard_control/settings",
        label: "Cài đặt",
        matchPrefixes: ["/dashboard_control/settings"],
        icon: (
          <svg className={iconClass} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        ),
      },
    ],
  },
];

function isPathMatch(pathname: string | null, href: string, exact?: boolean, prefixes?: string[]) {
  if (!pathname) return false;
  if (exact) return pathname === href;
  if (prefixes && prefixes.length > 0) {
    return prefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

function isSubItemMatch(pathname: string | null, subItem: SubMenuItem) {
  if (!pathname) return false;
  // Tránh để "/dashboard_control/products" khớp nhầm "/dashboard_control/products-inactive"
  if (subItem.href === "/dashboard_control/products") {
    return pathname === "/dashboard_control/products" || pathname.startsWith("/dashboard_control/products/");
  }
  return isPathMatch(pathname, subItem.href, false, subItem.matchPrefixes);
}

interface AdminSidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

/**
 * Thanh menu quản trị cột trái theo phong cách WordPress (wp-admin):
 * - Phân nhóm tính năng rõ ràng, hỗ trợ menu con xổ xuống
 * - Có nút Thu gọn / Mở rộng menu trên Desktop
 * - Có Drawer trượt trên Mobile
 */
export function AdminSidebar({ mobileOpen, onCloseMobile }: AdminSidebarProps) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [openMenus, setOpenMenus] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!mobileOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onCloseMobile();
      }
    };

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobileOpen, onCloseMobile]);

  const toggleSubmenu = (id: string, currentlyOpen: boolean) => {
    setOpenMenus((prev) => ({
      ...prev,
      [id]: !currentlyOpen,
    }));
  };

  const renderMenuContent = (isCollapsed: boolean) => (
    <div className="flex flex-col h-full bg-stone-950 text-stone-300 select-none">
      {/* Danh sách các nhóm menu */}
      <nav
        aria-label="Menu quản trị"
        className={`flex-1 py-3 space-y-4 ${
          isCollapsed ? "overflow-visible" : "overflow-y-auto overflow-x-hidden"
        }`}
      >
        {ADMIN_MENU_GROUPS.map((group, groupIndex) => (
          <div key={group.id}>
            {!isCollapsed ? (
              <div className="px-4 mb-1.5 text-[10px] font-bold uppercase tracking-widest text-stone-500">
                {group.title}
              </div>
            ) : (
              groupIndex > 0 && <div className="mx-3 my-2 border-t border-stone-800/80" />
            )}

            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const isActive = isPathMatch(pathname, item.href, item.exact, item.matchPrefixes);
                const hasChildren = Boolean(item.children && item.children.length > 0);
                const isSubmenuOpen =
                  hasChildren && (openMenus[item.id] !== undefined ? openMenus[item.id] : isActive);

                return (
                  <li key={item.id} className="relative group/item">
                    <div
                      className={`relative flex items-center transition-colors ${
                        isActive
                          ? "bg-amber-600 text-stone-950 font-bold"
                          : "text-stone-300 hover:bg-stone-900 hover:text-amber-400"
                      }`}
                    >
                      {/* Thanh đánh dấu bên trái giống WordPress */}
                      {isActive && (
                        <span
                          aria-hidden="true"
                          className="absolute left-0 top-0 bottom-0 w-1 bg-amber-300"
                        />
                      )}

                      <Link
                        href={item.href}
                        onClick={onCloseMobile}
                        title={isCollapsed ? item.label : undefined}
                        className={`flex-1 flex items-center gap-3 py-2.5 text-[13px] leading-tight transition-colors ${
                          isCollapsed ? "justify-center px-2" : "pl-4 pr-2"
                        }`}
                      >
                        <span className={isActive ? "text-stone-950" : "text-stone-400 group-hover/item:text-amber-400"}>
                          {item.icon}
                        </span>
                        {!isCollapsed && <span className="truncate">{item.label}</span>}
                      </Link>

                      {hasChildren && !isCollapsed && (
                        <button
                          type="button"
                          onClick={() => toggleSubmenu(item.id, isSubmenuOpen)}
                          aria-label={`${isSubmenuOpen ? "Thu gọn" : "Mở rộng"} menu ${item.label}`}
                          aria-expanded={isSubmenuOpen}
                          className={`px-2.5 py-2.5 cursor-pointer transition-colors ${
                            isActive
                              ? "text-stone-950 hover:bg-amber-500/50"
                              : "text-stone-500 hover:text-stone-200"
                          }`}
                        >
                          <svg
                            className={`w-3.5 h-3.5 transition-transform duration-150 ${
                              isSubmenuOpen ? "rotate-90" : ""
                            }`}
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="m9 18 6-6-6-6" />
                          </svg>
                        </button>
                      )}
                    </div>

                    {/* Menu con (Submenu) khi sidebar mở rộng */}
                    {hasChildren && !isCollapsed && isSubmenuOpen && (
                      <ul className="bg-stone-900/95 border-l-2 border-amber-600/70 py-1.5">
                        {item.children!.map((subItem) => {
                          const subActive = isSubItemMatch(pathname, subItem);
                          return (
                            <li key={subItem.href}>
                              <Link
                                href={subItem.href}
                                onClick={onCloseMobile}
                                className={`flex items-center gap-2 pl-9 pr-3 py-1.5 text-xs transition-colors ${
                                  subActive
                                    ? "text-amber-400 font-bold"
                                    : "text-stone-400 hover:text-stone-100"
                                }`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                    subActive ? "bg-amber-400" : "bg-stone-600"
                                  }`}
                                />
                                <span className="truncate">{subItem.label}</span>
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    )}

                    {/* Flyout menu khi sidebar đang thu gọn trên Desktop (giống WordPress) */}
                    {isCollapsed && (
                      <div className="hidden lg:group-hover/item:block lg:group-focus-within/item:block absolute left-full top-0 z-50 min-w-44 bg-stone-900 border border-stone-800 shadow-xl py-1.5">
                        <Link
                          href={item.href}
                          className={`block px-3.5 py-1.5 text-xs font-bold ${
                            isActive ? "text-amber-400" : "text-white hover:text-amber-400"
                          }`}
                        >
                          {item.label}
                        </Link>
                        {hasChildren && (
                          <div className="mt-1 pt-1 border-t border-stone-800 space-y-0.5">
                            {item.children!.map((subItem) => {
                              const subActive = isSubItemMatch(pathname, subItem);
                              return (
                                <Link
                                  key={subItem.href}
                                  href={subItem.href}
                                  className={`block px-3.5 py-1.5 text-xs ${
                                    subActive
                                      ? "text-amber-400 font-semibold bg-stone-800/60"
                                      : "text-stone-300 hover:text-white hover:bg-stone-800/40"
                                  }`}
                                >
                                  {subItem.label}
                                </Link>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Nút Thu gọn / Mở rộng menu ở chân cột trái (Desktop) */}
      <div className="hidden lg:block border-t border-stone-800/90 p-1.5">
        <button
          type="button"
          onClick={() => setCollapsed((prev) => !prev)}
          title={collapsed ? "Mở rộng menu" : "Thu gọn menu"}
          className="w-full flex items-center gap-3 px-2.5 py-2 rounded-md text-xs font-medium text-stone-400 hover:text-amber-400 hover:bg-stone-900 transition-colors cursor-pointer"
        >
          <svg
            className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
              collapsed ? "rotate-180 mx-auto" : ""
            }`}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="12" cy="12" r="10" />
            <path d="m14 8-4 4 4 4" />
          </svg>
          {!collapsed && <span>Thu gọn menu</span>}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Sidebar cố định bên trái trên Desktop */}
      <aside
        className={`hidden lg:block shrink-0 bg-stone-950 border-r border-stone-800 sticky top-12 h-[calc(100vh-3rem)] transition-all duration-200 z-30 ${
          collapsed ? "w-14" : "w-56"
        }`}
      >
        {renderMenuContent(collapsed)}
      </aside>

      {/* Sidebar Drawer trượt trên Mobile/Tablet */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Menu quản trị"
        >
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-64 max-w-[82vw] h-full bg-stone-950 border-r border-stone-800 shadow-2xl flex flex-col z-10">
            <div className="flex items-center justify-between px-4 h-12 shrink-0 border-b border-stone-800">
              <span className="text-xs font-extrabold tracking-wider uppercase text-amber-400">
                Menu Quản Trị
              </span>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Đóng menu"
                className="p-1.5 rounded-lg text-stone-400 hover:text-white hover:bg-stone-800 cursor-pointer"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-hidden">{renderMenuContent(false)}</div>
          </aside>
        </div>
      )}
    </>
  );
}
