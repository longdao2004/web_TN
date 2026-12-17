"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Store,
  Mail,
  Lock,
  User,
  Phone,
  MapPin,
  FileText,
  Loader2,
  ArrowLeft,
  Clock,
  CheckCircle2,
  LogOut,
} from "lucide-react";
import { toast } from "sonner";
import { Header } from "@/components/layout/PublicLayout/Header";
import { Footer } from "@/components/layout/PublicLayout/Footer";
import { Checkbox } from "@/components/ui/Checkbox";
import { authService } from "@/services/auth.service";
import { useAuthStore } from "@/store/auth.store";

export default function SellerPortalPage() {
  const router = useRouter();
  const { isAuthenticated, user, logout } = useAuthStore();

  const [mounted, setMounted] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [registeredSuccess, setRegisteredSuccess] = useState(false);
  const [registeredEmail, setRegisteredEmail] = useState("");

  // Form đăng ký Người bán + Mở gian hàng (1 bước)
  const [registerForm, setRegisterForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    password: "",
    confirmPassword: "",
    storeName: "",
    storeAddress: "",
    storeDescription: "",
  });

  // Trạng thái đồng ý điều khoản & phí chiết khấu hoa hồng sàn 5%
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [agreeTermsError, setAgreeTermsError] = useState("");

  useEffect(() => {
    setMounted(true);
  }, []);

  // Nếu đã đăng nhập bằng tài khoản SELLER thì đẩy thẳng vào bảng điều khiển Người bán
  useEffect(() => {
    if (mounted && isAuthenticated && user?.role === "SELLER") {
      router.replace("/seller");
    }
  }, [mounted, isAuthenticated, user, router]);

  const handleSellerRegister = async (e: React.FormEvent) => {
    e.preventDefault();

    if (registerForm.password.length < 6) {
      toast.error("Mật khẩu phải có ít nhất 6 ký tự!");
      return;
    }

    if (registerForm.password !== registerForm.confirmPassword) {
      toast.error("Mật khẩu xác nhận không khớp!");
      return;
    }

    const phoneRegex = /^(84|0[3|5|7|8|9])([0-9]{8})$/;
    if (!phoneRegex.test(registerForm.phone.trim())) {
      toast.error(
        "Số điện thoại không hợp lệ (gồm 10 chữ số theo đầu số Việt Nam)!"
      );
      return;
    }

    if (!agreeTerms) {
      const msg =
        "Vui lòng đồng ý với điều khoản và mức hoa hồng sàn 5% trước khi gửi hồ sơ!";
      setAgreeTermsError(msg);
      toast.error(msg);
      return;
    }

    setIsLoading(true);
    try {
      const submittedEmail = registerForm.email.trim();
      const res = await authService.registerSeller({
        fullName: registerForm.fullName.trim(),
        email: submittedEmail,
        phone: registerForm.phone.trim(),
        password: registerForm.password,
        storeName: registerForm.storeName.trim(),
        storeAddress: registerForm.storeAddress.trim(),
        storeDescription: registerForm.storeDescription.trim(),
      });

      if (res?.userId && typeof window !== "undefined") {
        localStorage.setItem(`store_pending_approval_${res.userId}`, "true");
      }

      toast.success("Đăng ký mở gian hàng thành công!", {
        description:
          "Email xác nhận đã được gửi tới hộp thư của bạn. Hồ sơ đang chờ Quản trị viên phê duyệt.",
        duration: 6000,
      });

      setRegisteredEmail(submittedEmail);
      setRegisterForm({
        fullName: "",
        email: "",
        phone: "",
        password: "",
        confirmPassword: "",
        storeName: "",
        storeAddress: "",
        storeDescription: "",
      });
      setAgreeTerms(false);
      setAgreeTermsError("");
      setRegisteredSuccess(true);
    } catch (error: any) {
      toast.error(error?.message || "Đăng ký mở gian hàng thất bại!");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-gray-50">
      <Header />

      <main className="flex-1 w-full py-10 px-4 sm:px-6 lg:px-8 flex flex-col justify-center">
        <div className="mx-auto w-full max-w-2xl">
          <div className="mb-6">
            <Link
              href="/"
              className="inline-flex items-center gap-2 text-sm font-medium text-gray-500 hover:text-emerald-600 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Quay lại trang chủ
            </Link>
          </div>

          <div className="bg-white rounded-3xl border border-gray-100 shadow-xl overflow-hidden">
            {/* Banner tiêu đề Kênh Người Bán */}
            <div className="bg-gradient-to-r from-emerald-700 to-emerald-600 px-6 sm:px-8 py-7 text-white">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
                  <Store className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h1 className="text-2xl font-extrabold tracking-tight">
                    Đăng ký Kênh Người Bán
                  </h1>
                  <p className="text-emerald-100 text-sm">
                    Tạo tài khoản và mở gian hàng nông sản sạch trên AgriMarket chỉ trong 1 bước
                  </p>
                </div>
              </div>
            </div>

            {/* Nếu đang đăng nhập bằng BUYER hoặc ADMIN thì nhắc đăng xuất */}
            {mounted && isAuthenticated && user && user.role !== "SELLER" ? (
              <div className="p-6 sm:p-8 text-center space-y-5">
                <div className="w-14 h-14 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
                  <Store className="w-7 h-7" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-gray-900">
                    Bạn đang đăng nhập bằng tài khoản{" "}
                    {user.role === "ADMIN" ? "Quản trị viên" : "Người mua"}
                  </h2>
                  <p className="text-sm text-gray-500 mt-1 max-w-md mx-auto">
                    Để đăng ký mở gian hàng mới, vui lòng đăng xuất tài khoản hiện
                    tại ({user.email}).
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-3">
                  <button
                    onClick={() => {
                      logout();
                      toast.success(
                        "Đã đăng xuất. Bạn có thể đăng ký mở gian hàng ngay."
                      );
                    }}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    Đăng xuất để đăng ký Người bán
                  </button>
                  <Link
                    href={user.role === "ADMIN" ? "/admin" : "/"}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-gray-200 hover:bg-gray-50 text-gray-700 text-sm font-semibold transition"
                  >
                    Quay lại
                  </Link>
                </div>
              </div>
            ) : registeredSuccess ? (
              <div className="p-6 sm:p-8 text-center space-y-5">
                <div className="w-16 h-16 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
                  <Clock className="w-8 h-8" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-gray-900">
                    Đã gửi hồ sơ đăng ký mở gian hàng!
                  </h2>
                  <p className="text-sm text-gray-600 mt-2 max-w-md mx-auto leading-relaxed">
                    Thông tin tài khoản và gian hàng của bạn đã được lưu trên hệ
                    thống và đang chờ <strong>Quản trị viên (Admin)</strong> phê
                    duyệt. Chúng tôi đã gửi email xác nhận tới{" "}
                    <strong>{registeredEmail || "hộp thư của bạn"}</strong>. Ngay
                    khi được phê duyệt, bạn sẽ nhận được email thông báo để đăng
                    nhập và bắt đầu đăng bán nông sản.
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-3 pt-2">
                  <Link
                    href="/dang-nhap"
                    className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold transition"
                  >
                    Đi tới trang Đăng nhập
                  </Link>
                  <Link
                    href="/"
                    className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl border border-gray-200 hover:bg-gray-50 text-gray-700 text-sm font-semibold transition"
                  >
                    Về trang chủ
                  </Link>
                </div>
              </div>
            ) : (
              <div className="p-6 sm:p-8">
                <form onSubmit={handleSellerRegister} className="space-y-6">
                  {/* PHẦN 1: THÔNG TIN TÀI KHOẢN CHỦ CỬA HÀNG */}
                  <div className="space-y-4">
                    <h3 className="text-sm font-bold uppercase tracking-wider text-emerald-700 border-b border-gray-100 pb-2">
                      1. Thông tin tài khoản chủ cửa hàng
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-semibold text-gray-700 mb-1">
                          Họ và tên <span className="text-red-500">*</span>
                        </label>
                        <div className="relative">
                          <User className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            required
                            placeholder="Nguyễn Văn A"
                            value={registerForm.fullName}
                            onChange={(e) =>
                              setRegisterForm({
                                ...registerForm,
                                fullName: e.target.value,
                              })
                            }
                            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-sm font-semibold text-gray-700 mb-1">
                          Số điện thoại <span className="text-red-500">*</span>
                        </label>
                        <div className="relative">
                          <Phone className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="tel"
                            required
                            placeholder="0912345678"
                            value={registerForm.phone}
                            onChange={(e) =>
                              setRegisterForm({
                                ...registerForm,
                                phone: e.target.value,
                              })
                            }
                            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          />
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-1">
                        Email đăng nhập <span className="text-red-500">*</span>
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="email"
                          required
                          placeholder="nhavuon@example.com"
                          value={registerForm.email}
                          onChange={(e) =>
                            setRegisterForm({
                              ...registerForm,
                              email: e.target.value,
                            })
                          }
                          className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-semibold text-gray-700 mb-1">
                          Mật khẩu <span className="text-red-500">*</span>
                        </label>
                        <div className="relative">
                          <Lock className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="password"
                            required
                            minLength={6}
                            placeholder="Ít nhất 6 ký tự"
                            value={registerForm.password}
                            onChange={(e) =>
                              setRegisterForm({
                                ...registerForm,
                                password: e.target.value,
                              })
                            }
                            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-sm font-semibold text-gray-700 mb-1">
                          Xác nhận mật khẩu{" "}
                          <span className="text-red-500">*</span>
                        </label>
                        <div className="relative">
                          <Lock className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="password"
                            required
                            minLength={6}
                            placeholder="Nhập lại mật khẩu"
                            value={registerForm.confirmPassword}
                            onChange={(e) =>
                              setRegisterForm({
                                ...registerForm,
                                confirmPassword: e.target.value,
                              })
                            }
                            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* PHẦN 2: THÔNG TIN GIAN HÀNG / NHÀ VƯỜN */}
                  <div className="space-y-4">
                    <h3 className="text-sm font-bold uppercase tracking-wider text-emerald-700 border-b border-gray-100 pb-2">
                      2. Thông tin Gian hàng / Nhà vườn
                    </h3>

                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-1">
                        Tên cửa hàng / Hợp tác xã{" "}
                        <span className="text-red-500">*</span>
                      </label>
                      <div className="relative">
                        <Store className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          required
                          placeholder="VD: Nông trại Hữu cơ Đà Lạt"
                          value={registerForm.storeName}
                          onChange={(e) =>
                            setRegisterForm({
                              ...registerForm,
                              storeName: e.target.value,
                            })
                          }
                          className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-1">
                        Địa chỉ nhà vườn / kho hàng{" "}
                        <span className="text-red-500">*</span>
                      </label>
                      <div className="relative">
                        <MapPin className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          required
                          placeholder="VD: Xã Xuân Trường, TP. Đà Lạt, Lâm Đồng"
                          value={registerForm.storeAddress}
                          onChange={(e) =>
                            setRegisterForm({
                              ...registerForm,
                              storeAddress: e.target.value,
                            })
                          }
                          className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-1">
                        Mô tả ngắn về gian hàng
                      </label>
                      <div className="relative">
                        <FileText className="w-4 h-4 text-gray-400 absolute left-3.5 top-3" />
                        <textarea
                          rows={3}
                          placeholder="Giới thiệu nông sản chủ lực, tiêu chuẩn VietGAP/GlobalGAP..."
                          value={registerForm.storeDescription}
                          onChange={(e) =>
                            setRegisterForm({
                              ...registerForm,
                              storeDescription: e.target.value,
                            })
                          }
                          className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Ô tích điều khoản mở gian hàng và đồng ý mức hoa hồng sàn 5% */}
                  <div className="space-y-1 pt-1">
                    <div className="flex items-start gap-2">
                      <div className="flex h-5 items-center">
                        <Checkbox
                          id="sellerAgreeTerms"
                          name="sellerAgreeTerms"
                          checked={agreeTerms}
                          onChange={(e) => {
                            setAgreeTerms(e.target.checked);
                            if (e.target.checked) setAgreeTermsError("");
                          }}
                        />
                      </div>
                      <label
                        htmlFor="sellerAgreeTerms"
                        className="text-sm text-gray-600 leading-snug cursor-pointer select-none"
                      >
                        Tôi đồng ý với{" "}
                        <Link
                          href="#"
                          className="font-medium text-emerald-600 hover:text-emerald-500 hover:underline"
                        >
                          Điều khoản sử dụng
                        </Link>
                        ,{" "}
                        <Link
                          href="#"
                          className="font-medium text-emerald-600 hover:text-emerald-500 hover:underline"
                        >
                          Chính sách Người bán
                        </Link>{" "}
                        và mức{" "}
                        <span className="font-semibold text-gray-800">
                          hoa hồng sàn 5%
                        </span>{" "}
                        trên giá trị sản phẩm mỗi đơn hàng hoàn thành của AgriMarket.
                      </label>
                    </div>
                    {agreeTermsError && (
                      <p className="text-sm text-red-500 mt-1 ml-6">
                        {agreeTermsError}
                      </p>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm transition flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                  >
                    {isLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4" />
                    )}
                    Gửi hồ sơ đăng ký mở Gian hàng
                  </button>

                  <p className="text-center text-sm text-gray-500">
                    Đã có gian hàng được duyệt?{" "}
                    <Link
                      href="/dang-nhap"
                      className="font-bold text-emerald-600 hover:underline"
                    >
                      Đăng nhập ngay
                    </Link>
                  </p>
                </form>
              </div>
            )}
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
