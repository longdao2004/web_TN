"use client";
import React, { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { PageContainer } from "../core";
import { SearchBox, Button, Avatar, Dropdown } from "@/components/ui";
import { useCartStore } from "@/store/useCartStore";
import { useAuthStore } from "@/store/auth.store";
import { NotificationPopover } from "./NotificationPopover";
import { ShoppingCart, Menu, Store } from "lucide-react";

export const Header = () => {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isMounted, setIsMounted] = useState(false);

  const totalItems = useCartStore((state) => state.totalItems);
  const fetchCart = useCartStore((state) => state.fetchCart);

  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const user = useAuthStore((state) => state.user);
  const fetchUser = useAuthStore((state) => state.fetchUser);
  const logout = useAuthStore((state) => state.logout);

  const router = useRouter();

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsMounted(true);
    if (isAuthenticated) {
      fetchUser();
      fetchCart();
    }
  }, [fetchCart, fetchUser, isAuthenticated]);

  const handleLogout = () => {
    logout();
    router.push("/dang-nhap");
  };

  return (
    <header className="sticky top-0 z-40 w-full border-b border-[var(--color-border)] bg-white/80 backdrop-blur-md">
      <PageContainer className="max-w-[1440px]">
        <div className="flex h-20 items-center justify-between gap-3">
          <div className="flex items-center gap-5 shrink-0">
            {/* Logo & Menu di động */}
            <div className="flex items-center gap-3">
              <button
                className="lg:hidden p-2 -ml-2 text-gray-600 hover:text-gray-900"
                onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              >
                <Menu className="h-6 w-6" />
              </button>
              <Link href="/" className="flex items-center gap-2 shrink-0">
                <Image
                  src="/images/logos/screen.png"
                  alt="AgriMarket Logo"
                  width={200}
                  height={56}
                  className="h-12 xl:h-14 w-auto object-contain"
                  priority
                />
              </Link>
            </div>

            {/* Điều hướng Desktop */}
            <nav className="hidden lg:flex items-center gap-4 xl:gap-5 text-sm font-medium text-[var(--color-text-secondary)] whitespace-nowrap">
              <Link
                href="/san-pham"
                className="hover:text-[var(--color-primary)] transition-colors"
              >
                Sản phẩm
              </Link>
              <Link
                href="/cua-hang"
                className="hover:text-[var(--color-primary)] transition-colors"
              >
                Cửa hàng
              </Link>
              <Link
                href="/gioi-thieu"
                className="hover:text-[var(--color-primary)] transition-colors"
              >
                Giới thiệu
              </Link>
              <Link
                href="/tin-tuc"
                className="hover:text-[var(--color-primary)] transition-colors"
              >
                Tin tức
              </Link>
              <Link
                href="/lien-he"
                className="hover:text-[var(--color-primary)] transition-colors"
              >
                Liên hệ
              </Link>
            </nav>
          </div>

          {/* Thanh tìm kiếm */}
          <div className="hidden md:flex flex-1 min-w-[200px] max-w-lg mx-2">
            <SearchBox
              placeholder="Tìm kiếm nông sản, cửa hàng..."
              fullWidth
              onSearch={(val) => {
                if (val && val.trim()) {
                  // Chuyển hướng tới trang tìm kiếm tổng hợp (Global Search)
                  router.push(`/tim-kiem?q=${encodeURIComponent(val.trim())}`);
                }
              }}
            />
          </div>

          {/* Hành động của người dùng */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <NotificationPopover />

            <Link href="/gio-hang">
              <Button
                variant="ghost"
                size="icon"
                className="relative text-gray-600"
              >
                <ShoppingCart className="h-5 w-5" />
                {totalItems > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--color-primary)] text-[10px] font-bold text-white animate-in zoom-in duration-300">
                    {totalItems > 99 ? "99+" : totalItems}
                  </span>
                )}
              </Button>
            </Link>

            <div className="hidden sm:flex items-center gap-2 ml-1 border-l border-gray-200 pl-3">
              {!isMounted ? (
                <div className="w-24 h-9 bg-gray-100 animate-pulse rounded-md"></div>
              ) : isAuthenticated ? (
                <Dropdown
                  align="right"
                  trigger={
                    <div className="flex items-center gap-2 cursor-pointer hover:opacity-80 transition-opacity">
                      <span className="text-sm font-medium text-gray-700 hidden md:block max-w-[130px] truncate">
                        {user?.fullName || "Tài khoản"}
                      </span>
                      <Avatar
                        src={user?.avatarUrl || ""}
                        fallback={user?.fullName?.charAt(0) || "U"}
                        size="sm"
                        className="ring-2 ring-transparent hover:ring-[var(--color-primary)] transition-all"
                      />
                    </div>
                  }
                  items={[
                    // Nếu là SELLER thì chèn thêm nút Kênh Người Bán
                    ...(user?.role === "SELLER"
                      ? [
                          {
                            label: "Kênh Người Bán",
                            onClick: () => router.push("/seller"),
                          },
                        ]
                      : []),

                    // Nếu là ADMIN thì tách biệt hoàn toàn: chỉ hiển thị Kênh Quản Trị và Đăng xuất
                    ...(user?.role === "ADMIN"
                      ? [
                          {
                            label: "Kênh Quản Trị",
                            onClick: () => router.push("/admin"),
                          },
                        ]
                      : [
                          {
                            label: "Tài khoản",
                            onClick: () => router.push("/tai-khoan"),
                          },
                          {
                            label: "Đơn hàng của tôi",
                            onClick: () => router.push("/tai-khoan/don-hang"),
                          },
                        ]),
                    { label: "Đăng xuất", onClick: handleLogout },
                  ]}
                />
              ) : (
                <div className="flex items-center gap-1.5 whitespace-nowrap">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => router.push("/dang-nhap")}
                  >
                    Đăng nhập
                  </Button>
                  <Button size="sm" onClick={() => router.push("/dang-ky")}>
                    Đăng ký
                  </Button>
                </div>
              )}

              {(!isMounted || user?.role !== "ADMIN") && (
                <Link
                  href={
                    isMounted && user?.role === "SELLER"
                      ? "/seller"
                      : "/kenh-nguoi-ban"
                  }
                  className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 transition-colors whitespace-nowrap shrink-0"
                >
                  <Store className="h-3.5 w-3.5" />
                  Kênh Người Bán
                </Link>
              )}
            </div>
          </div>
        </div>
      </PageContainer>

      {/* Menu thả xuống di động (khớp đúng chiều cao h-20 của Header) */}
      {isMobileMenuOpen && (
        <div className="lg:hidden absolute top-20 left-0 w-full bg-white border-b border-[var(--color-border)] shadow-lg animate-in slide-in-from-top-2">
          <nav className="flex flex-col p-4 space-y-4 text-sm font-medium text-[var(--color-text-secondary)]">
            <Link
              href="/san-pham"
              className="hover:text-[var(--color-primary)] transition-colors"
              onClick={() => setIsMobileMenuOpen(false)}
            >
              Sản phẩm
            </Link>
            <Link
              href="/cua-hang"
              className="hover:text-[var(--color-primary)] transition-colors"
              onClick={() => setIsMobileMenuOpen(false)}
            >
              Cửa hàng
            </Link>
            <Link
              href="/gioi-thieu"
              className="hover:text-[var(--color-primary)] transition-colors"
              onClick={() => setIsMobileMenuOpen(false)}
            >
              Giới thiệu
            </Link>
            <Link
              href="/tin-tuc"
              className="hover:text-[var(--color-primary)] transition-colors"
              onClick={() => setIsMobileMenuOpen(false)}
            >
              Tin tức
            </Link>
            <Link
              href="/lien-he"
              className="hover:text-[var(--color-primary)] transition-colors"
              onClick={() => setIsMobileMenuOpen(false)}
            >
              Liên hệ
            </Link>
            {(!isMounted || user?.role !== "ADMIN") && (
              <Link
                href={isMounted && user?.role === "SELLER" ? "/seller" : "/kenh-nguoi-ban"}
                className="inline-flex items-center gap-2 text-emerald-700 font-semibold hover:text-emerald-800 transition-colors"
                onClick={() => setIsMobileMenuOpen(false)}
              >
                <Store className="h-4 w-4" />
                Kênh Người Bán
              </Link>
            )}
            <div className="pt-4 border-t border-[var(--color-border)] flex flex-col space-y-4">
              {!isMounted ? null : isAuthenticated ? (
                <>
                  {user?.role === "ADMIN" ? (
                    <Link
                      href="/admin"
                      className="font-semibold text-emerald-700 hover:text-emerald-800 transition-colors"
                      onClick={() => setIsMobileMenuOpen(false)}
                    >
                      Kênh Quản trị viên
                    </Link>
                  ) : (
                    <>
                      <Link
                        href="/tai-khoan"
                        className="hover:text-[var(--color-primary)] transition-colors"
                        onClick={() => setIsMobileMenuOpen(false)}
                      >
                        {user?.fullName || "Tài khoản"}
                      </Link>
                      <Link
                        href="/tai-khoan/don-hang"
                        className="hover:text-[var(--color-primary)] transition-colors"
                        onClick={() => setIsMobileMenuOpen(false)}
                      >
                        Đơn hàng của tôi
                      </Link>
                    </>
                  )}
                  <button
                    onClick={() => {
                      handleLogout();
                      setIsMobileMenuOpen(false);
                    }}
                    className="text-left text-red-600 hover:text-red-700 transition-colors"
                  >
                    Đăng xuất
                  </button>
                </>
              ) : (
                <>
                  <Link
                    href="/dang-nhap"
                    className="hover:text-[var(--color-primary)] transition-colors"
                    onClick={() => setIsMobileMenuOpen(false)}
                  >
                    Đăng nhập
                  </Link>
                  <Link
                    href="/dang-ky"
                    className="text-[var(--color-primary)] transition-colors"
                    onClick={() => setIsMobileMenuOpen(false)}
                  >
                    Đăng ký
                  </Link>
                </>
              )}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
};
