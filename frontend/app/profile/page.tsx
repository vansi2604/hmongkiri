"use client";

import { useState, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/auth-context";
import { mediaService } from "@/services/media.service";
import { getErrorMessage } from "@/lib/errors";
import { MediaFile } from "@/types/media";

export default function ProfilePage() {
  const router = useRouter();
  const { user, isAuthenticated, isLoading, updateProfile, logout, isStaffOrAdmin } =
    useAuth();

  // Profile fields state
  const [fullName, setFullName] = useState("");
  const [address, setAddress] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");

  // Password fields state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // UI state
  const [isUpdatingProfile, setIsUpdatingProfile] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [isAvatarModalOpen, setIsAvatarModalOpen] = useState(false);
  const [allowedAvatars, setAllowedAvatars] = useState<MediaFile[]>([]);
  const [isLoadingAvatars, setIsLoadingAvatars] = useState(false);
  const [selectedAvatarUrl, setSelectedAvatarUrl] = useState<string>("");
  const [isSavingAvatar, setIsSavingAvatar] = useState(false);
  const [avatarModalError, setAvatarModalError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push("/login?redirect=/profile");
    }
  }, [isLoading, isAuthenticated, router]);

  useEffect(() => {
    if (!user) return;
    const timer = setTimeout(() => {
      setFullName(user.profile?.full_name || "");
      setAddress(user.profile?.address || "");
      setAvatarUrl(user.profile?.avatar_url || "");
    }, 0);
    return () => clearTimeout(timer);
  }, [user]);

  // Open Avatar Picker Modal & fetch allowed avatars
  const handleOpenAvatarModal = async () => {
    setIsAvatarModalOpen(true);
    setSelectedAvatarUrl(avatarUrl);
    setAvatarModalError(null);
    setIsLoadingAvatars(true);
    try {
      const list = await mediaService.getAllowedAvatars();
      setAllowedAvatars(list);
    } catch (err) {
      setAvatarModalError(getErrorMessage(err, "Không thể tải danh sách ảnh đại diện."));
    } finally {
      setIsLoadingAvatars(false);
    }
  };

  const handleSaveSelectedAvatar = async (nextUrl: string | null) => {
    setIsSavingAvatar(true);
    setAvatarModalError(null);
    setFeedback(null);
    try {
      await updateProfile({ avatar_url: nextUrl ?? "" });
      setAvatarUrl(nextUrl ?? "");
      setIsAvatarModalOpen(false);
      setFeedback({
        type: "success",
        message: nextUrl
          ? "Cập nhật ảnh đại diện thành công!"
          : "Đã gỡ ảnh đại diện về mặc định.",
      });
    } catch (err) {
      setAvatarModalError(getErrorMessage(err, "Không thể cập nhật ảnh đại diện."));
    } finally {
      setIsSavingAvatar(false);
    }
  };

  // Submit Update Profile
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setIsUpdatingProfile(true);

    try {
      await updateProfile({
        full_name: fullName.trim(),
        address: address.trim(),
      });
      setFeedback({
        type: "success",
        message: "Thông tin hồ sơ đã được cập nhật thành công!",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        message: getErrorMessage(err, "Cập nhật hồ sơ thất bại."),
      });
    } finally {
      setIsUpdatingProfile(false);
    }
  };

  // Submit Change Password
  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (newPassword !== confirmPassword) {
      setFeedback({
        type: "error",
        message: "Mật khẩu mới và mật khẩu xác nhận không trùng khớp.",
      });
      return;
    }

    if (newPassword.length < 6) {
      setFeedback({
        type: "error",
        message: "Mật khẩu mới phải có tối thiểu 6 ký tự.",
      });
      return;
    }

    setIsChangingPassword(true);
    try {
      await updateProfile({
        current_password: currentPassword,
        new_password: newPassword,
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setFeedback({
        type: "success",
        message: "Đổi mật khẩu thành công! Vui lòng ghi nhớ mật khẩu mới.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        message: getErrorMessage(err, "Đổi mật khẩu thất bại. Vui lòng kiểm tra lại mật khẩu hiện tại."),
      });
    } finally {
      setIsChangingPassword(false);
    }
  };

  if (isLoading) {
    return (
      <main className="min-h-[70vh] flex items-center justify-center">
        <div className="flex items-center gap-3 text-stone-500 text-sm">
          <svg className="animate-spin h-5 w-5 text-amber-700" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
          </svg>
          <span>Đang nạp thông tin hồ sơ...</span>
        </div>
      </main>
    );
  }

  if (!user) {
    return null;
  }

  const avatarDisplayUrl = avatarUrl ? mediaService.getImageUrl(avatarUrl) : null;

  return (
    <main className="min-h-screen py-8 sm:py-12 bg-stone-100/60">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header Breadcrumb & Title */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
          <div>
            <div className="flex items-center gap-2 text-xs text-stone-500 mb-1">
              <Link href="/" className="hover:text-amber-800">Trang chủ</Link>
              <span>/</span>
              <span className="text-stone-800 font-semibold">Tài khoản cá nhân</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-serif font-black text-stone-900">
              Hồ Sơ & Cài Đặt Tài Khoản
            </h1>
          </div>

          <div className="flex items-center gap-2.5">
            {isStaffOrAdmin && (
              <Link
                href="/admin/tailors"
                className="px-4 py-2 bg-amber-800 hover:bg-amber-700 text-white text-xs font-bold rounded-xl shadow-xs transition-colors flex items-center gap-1.5"
              >
                <span>⚙️ Quản Trị Staff</span>
              </Link>
            )}
            <button
              onClick={logout}
              className="px-4 py-2 bg-white hover:bg-rose-50 text-rose-700 border border-stone-200 hover:border-rose-300 text-xs font-semibold rounded-xl transition-colors cursor-pointer"
            >
              Đăng Xuất
            </button>
          </div>
        </div>

        {/* Global Feedback Banner */}
        {feedback && (
          <div
            className={`mb-6 p-4 rounded-2xl border text-xs sm:text-sm flex items-center gap-3 transition-all ${
              feedback.type === "success"
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-rose-50 border-rose-200 text-rose-800"
            }`}
          >
            <span className="text-lg">{feedback.type === "success" ? "✓" : "⚠️"}</span>
            <span className="font-medium">{feedback.message}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Cột trái: User Card & Quick Navigation (4 cols) */}
          <div className="lg:col-span-4 space-y-6">
            {/* User Profile Summary Card */}
            <div className="bg-white rounded-3xl p-6 border border-stone-200 shadow-xs text-center relative overflow-hidden">
              <div className="absolute top-0 left-0 right-0 h-20 bg-gradient-to-r from-stone-900 to-amber-900" />

              <div className="relative pt-6">
                <button
                  type="button"
                  onClick={handleOpenAvatarModal}
                  title="Nhấn để chọn ảnh đại diện"
                  className="group relative w-24 h-24 mx-auto rounded-full ring-4 ring-white shadow-md overflow-hidden bg-stone-200 flex items-center justify-center cursor-pointer focus:outline-none focus:ring-amber-500"
                >
                  {avatarDisplayUrl ? (
                    <Image
                      src={avatarDisplayUrl}
                      alt={user.profile?.full_name || user.username}
                      fill
                      unoptimized
                      className="object-cover"
                      sizes="96px"
                    />
                  ) : (
                    <span className="font-serif font-black text-3xl text-stone-600 uppercase">
                      {user.username.slice(0, 2)}
                    </span>
                  )}
                  <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <span className="text-[11px] font-bold text-white px-2">Đổi ảnh</span>
                  </div>
                </button>

                <div className="mt-3 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={handleOpenAvatarModal}
                    className="text-xs text-amber-800 hover:text-amber-900 font-semibold cursor-pointer underline underline-offset-2"
                  >
                    Chọn ảnh đại diện
                  </button>
                </div>

                <h2 className="text-lg font-bold text-stone-900 mt-2">
                  {user.profile?.full_name || user.username}
                </h2>
                <p className="text-xs text-stone-500">@{user.username}</p>

                <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 uppercase">
                    {user.status}
                  </span>
                  {user.roles.map((role) => (
                    <span
                      key={role}
                      className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900"
                    >
                      {role.replace("ROLE_", "")}
                    </span>
                  ))}
                </div>
              </div>

              <div className="mt-6 pt-5 border-t border-stone-100 text-left space-y-2 text-xs">
                <div className="flex items-center justify-between text-stone-600">
                  <span className="text-stone-400">Email:</span>
                  <span className="font-medium truncate max-w-[180px]">{user.email}</span>
                </div>
                <div className="flex items-center justify-between text-stone-600">
                  <span className="text-stone-400">Số điện thoại:</span>
                  <span className="font-medium">{user.phone || "Chưa cập nhật"}</span>
                </div>
                <div className="flex items-center justify-between text-stone-600">
                  <span className="text-stone-400">Điểm tích lũy:</span>
                  <span className="font-bold text-amber-700">{user.profile?.loyalty_points ?? 0} điểm</span>
                </div>
                <div className="flex items-center justify-between text-stone-600">
                  <span className="text-stone-400">Ngày tham gia:</span>
                  <span className="font-medium">
                    {new Date(user.created_at).toLocaleDateString("vi-VN")}
                  </span>
                </div>
              </div>
            </div>

            {/* Quick Links Card */}
            <div className="bg-white rounded-3xl p-5 border border-stone-200 shadow-xs space-y-2">
              <h3 className="text-xs font-bold text-stone-400 uppercase tracking-wider px-3 mb-2">
                Quản lý hoạt động
              </h3>
              <Link
                href="/orders?tab=tailors"
                className="flex items-center justify-between px-3 py-2.5 rounded-xl hover:bg-stone-50 text-stone-700 hover:text-stone-900 text-xs font-medium transition-colors"
              >
                <span className="flex items-center gap-2.5">
                  <span className="text-base">✂️</span> Đơn May Đo Của Tôi
                </span>
                <span className="text-stone-400">›</span>
              </Link>
              <Link
                href="/orders?tab=rentals"
                className="flex items-center justify-between px-3 py-2.5 rounded-xl hover:bg-stone-50 text-stone-700 hover:text-stone-900 text-xs font-medium transition-colors"
              >
                <span className="flex items-center gap-2.5">
                  <span className="text-base">👘</span> Lịch Thuê Trang Phục
                </span>
                <span className="text-stone-400">›</span>
              </Link>
              <Link
                href="/orders?tab=buy"
                className="flex items-center justify-between px-3 py-2.5 rounded-xl hover:bg-stone-50 text-stone-700 hover:text-stone-900 text-xs font-medium transition-colors"
              >
                <span className="flex items-center gap-2.5">
                  <span className="text-base">📦</span> Đơn Hàng Mua Sắm
                </span>
                <span className="text-stone-400">›</span>
              </Link>
              <Link
                href="/tracking"
                className="flex items-center justify-between px-3 py-2.5 rounded-xl hover:bg-stone-50 text-stone-700 hover:text-stone-900 text-xs font-medium transition-colors"
              >
                <span className="flex items-center gap-2.5">
                  <span className="text-base">🔍</span> Tra Cứu Tiến Độ Công Khai
                </span>
                <span className="text-stone-400">›</span>
              </Link>
            </div>
          </div>

          {/* Cột phải: Forms Cập nhật Hồ sơ & Đổi Mật khẩu (8 cols) */}
          <div className="lg:col-span-8 space-y-8">
            {/* Form 1: Cập nhật thông tin */}
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-stone-200 shadow-xs">
              <h2 className="text-lg font-bold font-serif text-stone-900 mb-1">
                Thông Tin Cá Nhân
              </h2>
              <p className="text-xs text-stone-500 mb-6">
                Thông tin này sẽ được tự động điền khi bạn gửi yêu cầu may đo hoặc đặt mua hàng
              </p>

              <form onSubmit={handleSaveProfile} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 uppercase tracking-wider mb-1.5">
                      Họ và tên
                    </label>
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Hoàng Thị Mai"
                      className="w-full px-4 py-2.5 text-sm bg-stone-50 border border-stone-300 rounded-xl text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-700 focus:bg-white transition-all"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-stone-700 uppercase tracking-wider mb-1.5">
                      Số điện thoại (Cố định)
                    </label>
                    <input
                      type="text"
                      disabled
                      value={user.phone ?? ""}
                      className="w-full px-4 py-2.5 text-sm bg-stone-100 border border-stone-200 rounded-xl text-stone-500 cursor-not-allowed"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 uppercase tracking-wider mb-1.5">
                    Địa chỉ nhận hàng mặc định
                  </label>
                  <textarea
                    rows={2}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Số nhà, thôn bản, xã, huyện, tỉnh..."
                    className="w-full px-4 py-2.5 text-sm bg-stone-50 border border-stone-300 rounded-xl text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-700 focus:bg-white transition-all resize-none"
                  />
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    type="submit"
                    disabled={isUpdatingProfile}
                    className="px-6 py-2.5 bg-stone-900 hover:bg-amber-800 text-white font-semibold rounded-xl text-xs sm:text-sm transition-all duration-200 shadow-sm cursor-pointer disabled:opacity-60"
                  >
                    {isUpdatingProfile ? "Đang lưu..." : "Lưu Thay Đổi"}
                  </button>
                </div>
              </form>
            </div>

            {/* Form 2: Đổi Mật khẩu */}
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-stone-200 shadow-xs">
              <h2 className="text-lg font-bold font-serif text-stone-900 mb-1">
                Bảo Mật & Mật Khẩu
              </h2>
              <p className="text-xs text-stone-500 mb-6">
                Để bảo đảm an toàn cho tài khoản, vui lòng dùng mật khẩu mạnh tối thiểu 6 ký tự
              </p>

              <form onSubmit={handleChangePassword} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 uppercase tracking-wider mb-1.5">
                    Mật khẩu hiện tại
                  </label>
                  <input
                    type="password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Nhập mật khẩu đang dùng"
                    className="w-full px-4 py-2.5 text-sm bg-stone-50 border border-stone-300 rounded-xl text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-700 focus:bg-white transition-all"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 uppercase tracking-wider mb-1.5">
                      Mật khẩu mới
                    </label>
                    <input
                      type="password"
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Tối thiểu 6 ký tự"
                      className="w-full px-4 py-2.5 text-sm bg-stone-50 border border-stone-300 rounded-xl text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-700 focus:bg-white transition-all"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-stone-700 uppercase tracking-wider mb-1.5">
                      Xác nhận mật khẩu mới
                    </label>
                    <input
                      type="password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Nhập lại mật khẩu mới"
                      className="w-full px-4 py-2.5 text-sm bg-stone-50 border border-stone-300 rounded-xl text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-700 focus:bg-white transition-all"
                    />
                  </div>
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    type="submit"
                    disabled={isChangingPassword}
                    className="px-6 py-2.5 bg-stone-900 hover:bg-amber-800 text-white font-semibold rounded-xl text-xs sm:text-sm transition-all duration-200 shadow-sm cursor-pointer disabled:opacity-60"
                  >
                    {isChangingPassword ? "Đang đổi mật khẩu..." : "Đổi Mật Khẩu"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>
      {/* Modal chọn Avatar cho phép */}
      {isAvatarModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/60 backdrop-blur-xs"
          onClick={() => !isSavingAvatar && setIsAvatarModalOpen(false)}
        >
          <div
            className="bg-white rounded-3xl border border-stone-200 shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-stone-100 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-serif font-black text-stone-900">
                  Chọn Ảnh Đại Diện
                </h3>
                <p className="text-xs text-stone-500">
                  Chọn một trong các ảnh đại diện đã được quản trị viên cho phép sử dụng.
                </p>
              </div>
              <button
                type="button"
                disabled={isSavingAvatar}
                onClick={() => setIsAvatarModalOpen(false)}
                className="w-8 h-8 rounded-full hover:bg-stone-100 text-stone-500 flex items-center justify-center text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-6 overflow-y-auto flex-1 space-y-4">
              {avatarModalError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
                  ⚠️ {avatarModalError}
                </div>
              )}

              {isLoadingAvatars ? (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-4">
                  {Array.from({ length: 8 }).map((_, idx) => (
                    <div
                      key={idx}
                      className="aspect-square rounded-2xl bg-stone-200 animate-pulse"
                    />
                  ))}
                </div>
              ) : allowedAvatars.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <div className="w-14 h-14 mx-auto rounded-full bg-stone-100 flex items-center justify-center text-2xl">
                    🖼️
                  </div>
                  <p className="text-sm font-semibold text-stone-700">
                    Chưa có ảnh đại diện nào được mở chọn
                  </p>
                  <p className="text-xs text-stone-500">
                    Quản trị viên chưa thiết lập danh sách ảnh đại diện cho phép.
                  </p>
                  {isStaffOrAdmin && (
                    <Link
                      href="/dashboard_control/media"
                      className="inline-block mt-2 px-4 py-2 rounded-xl bg-stone-900 hover:bg-amber-800 text-white text-xs font-bold transition-colors"
                    >
                      Mở Thư viện Media → Tab Ảnh đại diện
                    </Link>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-4">
                  {allowedAvatars.map((item) => {
                    const isPicked = selectedAvatarUrl === item.url;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSelectedAvatarUrl(item.url)}
                        className={`group relative aspect-square rounded-2xl overflow-hidden border-2 transition-all cursor-pointer bg-stone-100 ${
                          isPicked
                            ? "border-amber-700 ring-2 ring-amber-600/30 shadow-md"
                            : "border-stone-200 hover:border-amber-500"
                        }`}
                        title={item.alt_text || item.filename}
                      >
                        <Image
                          src={mediaService.getImageUrl(item.url)}
                          alt={item.alt_text || item.filename}
                          fill
                          unoptimized
                          className="object-cover group-hover:scale-105 transition-transform"
                          sizes="160px"
                        />
                        {isPicked && (
                          <div className="absolute top-2 right-2 w-6 h-6 rounded-full bg-amber-700 text-white flex items-center justify-center text-xs font-black shadow-xs">
                            ✓
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-stone-100 bg-stone-50 flex flex-wrap items-center justify-between gap-3">
              <div>
                {avatarUrl && (
                  <button
                    type="button"
                    disabled={isSavingAvatar}
                    onClick={() => void handleSaveSelectedAvatar(null)}
                    className="px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 rounded-xl border border-rose-200 cursor-pointer disabled:opacity-50"
                  >
                    Gỡ ảnh hiện tại
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isSavingAvatar}
                  onClick={() => setIsAvatarModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-200 rounded-xl cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={
                    isSavingAvatar ||
                    !selectedAvatarUrl ||
                    selectedAvatarUrl === avatarUrl
                  }
                  onClick={() => void handleSaveSelectedAvatar(selectedAvatarUrl)}
                  className="px-5 py-2 text-xs font-bold text-white bg-stone-900 hover:bg-amber-800 rounded-xl shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSavingAvatar ? "Đang lưu..." : "Lưu Ảnh Đại Diện"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
