"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Button, Input, Card } from "@/components/ui";
import { userService } from "@/services/user.service";
import { UserProfile, UpdateProfileRequest } from "@/types/user";
import { toast } from "sonner";
import { Loader2, Camera, Lock, MapPin } from "lucide-react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/store/auth.store";

export default function ProfilePage() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  // Form Hồ sơ
  const [formData, setFormData] = useState<UpdateProfileRequest>({
    fullName: "",
    phone: "",
    address: "",
  });

  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string>("");

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isDirty, setIsDirty] = useState(false);

  // Form Đổi mật khẩu
  const [passwordData, setPasswordData] = useState({
    oldPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  const { logout, fetchUser } = useAuthStore();
  const router = useRouter();

  async function fetchProfile() {
    try {
      const data = await userService.getProfile();
      setProfile(data);
      setFormData({
        fullName: data.fullName || "",
        phone: data.phone || "",
        address: data.address || "",
      });
      setIsDirty(false);
    } catch (error: any) {
      if (error.message === "UNAUTHORIZED") {
        logout();
        toast.error("Phiên đăng nhập đã hết hạn");
        router.push("/dang-nhap");
      } else {
        console.error(error);
        toast.error("Không thể tải thông tin hồ sơ");
      }
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    fetchProfile();
  }, []);

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        toast.error("Ảnh không được vượt quá 5MB");
        return;
      }
      setAvatarFile(file);
      setAvatarPreview(URL.createObjectURL(file));
      setIsDirty(true);
    }
  };

  const validate = (): boolean => {
    const newErrors: Record<string, string> = {};
    if (!formData.fullName?.trim()) {
      newErrors.fullName = "Họ và tên không được để trống";
    }

    if (formData.phone && formData.phone.trim()) {
      const phoneRegex = /(84|0[3|5|7|8|9])+([0-9]{8})\b/;
      if (!phoneRegex.test(formData.phone)) {
        newErrors.phone = "Số điện thoại không hợp lệ";
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleChange = (field: keyof UpdateProfileRequest, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    setIsDirty(true);
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: "" }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setIsSaving(true);
    try {
      const formDataToSend = new FormData();
      formDataToSend.append("fullName", formData.fullName || "");
      // Chỉ gửi phone khi người dùng có nhập để tránh gửi chuỗi rỗng "" đụng ràng buộc unique trong DB
      const trimmedPhone = (formData.phone || "").trim();
      if (trimmedPhone) {
        formDataToSend.append("phone", trimmedPhone);
      }
      if (avatarFile) {
        formDataToSend.append("avatar", avatarFile);
      }

      const updatedProfile = await userService.updateProfile(formDataToSend as any);
      setProfile(updatedProfile);
      setFormData({
        fullName: updatedProfile.fullName || "",
        phone: updatedProfile.phone || "",
        address: updatedProfile.address || "",
      });
      setAvatarFile(null);
      setAvatarPreview("");
      setIsDirty(false);

      await fetchUser();
      toast.success("Cập nhật hồ sơ và ảnh đại diện thành công!");
    } catch (error: any) {
      if (error.message === "UNAUTHORIZED") {
        logout();
        toast.error("Phiên đăng nhập đã hết hạn");
        router.push("/dang-nhap");
      } else {
        console.error(error);
        toast.error("Không thể cập nhật hồ sơ. Vui lòng thử lại.");
      }
    } finally {
      setIsSaving(false);
    }
  };

  // Hàm xử lý Đổi mật khẩu
  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!passwordData.oldPassword || !passwordData.newPassword) {
      return toast.error("Vui lòng điền đầy đủ mật khẩu cũ và mới!");
    }

    if (passwordData.newPassword.length < 6) {
      return toast.error("Mật khẩu mới phải có ít nhất 6 ký tự!");
    }

    if (passwordData.newPassword !== passwordData.confirmPassword) {
      return toast.error("Mật khẩu xác nhận không khớp!");
    }

    setIsChangingPassword(true);
    try {
      await userService.changePassword({
        oldPassword: passwordData.oldPassword,
        newPassword: passwordData.newPassword,
      });

      toast.success("Đổi mật khẩu thành công!");
      setPasswordData({
        oldPassword: "",
        newPassword: "",
        confirmPassword: "",
      });
    } catch (error: any) {
      toast.error(error.message || "Đổi mật khẩu thất bại!");
    } finally {
      setIsChangingPassword(false);
    }
  };

  const handleCancel = () => {
    if (profile) {
      setFormData({
        fullName: profile.fullName || "",
        phone: profile.phone || "",
        address: profile.address || "",
      });
      setAvatarFile(null);
      setAvatarPreview("");
      setErrors({});
      setIsDirty(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-[var(--color-primary)]" />
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="flex h-64 items-center justify-center text-red-500">
        Không thể tải thông tin hồ sơ
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* KHỐI 1: HỒ SƠ CÁ NHÂN */}
      <Card className="p-6">
        <h1 className="text-2xl font-bold text-[var(--color-text-primary)] mb-6">
          Hồ sơ cá nhân
        </h1>

        {/* Khung ảnh đại diện */}
        <div className="flex items-center gap-6 pb-6 border-b border-gray-100 mb-6">
          <div className="relative group">
            <div className="w-24 h-24 rounded-full overflow-hidden border-2 border-emerald-500 shadow-md bg-gray-50 flex items-center justify-center">
              {avatarPreview || profile.avatarUrl ? (
                <img
                  src={avatarPreview || profile.avatarUrl || ""}
                  alt={profile.fullName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-2xl font-bold text-emerald-700">
                  {profile.fullName?.charAt(0) || "U"}
                </span>
              )}
            </div>

            <label
              htmlFor="avatar-upload-input"
              className="absolute bottom-0 right-0 p-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-full shadow-lg cursor-pointer transition transform hover:scale-110"
              title="Đổi ảnh đại diện"
            >
              <Camera className="w-4 h-4" />
              <input
                id="avatar-upload-input"
                type="file"
                accept="image/*"
                onChange={handleAvatarChange}
                className="hidden"
              />
            </label>
          </div>

          <div>
            <h3 className="font-semibold text-gray-900 text-base">{profile.fullName}</h3>
            <p className="text-sm text-gray-500">{profile.email}</p>
            <label
              htmlFor="avatar-upload-input"
              className="inline-block text-xs text-emerald-600 hover:text-emerald-700 hover:underline mt-1 font-medium cursor-pointer"
            >
              Bấm vào biểu tượng máy ảnh để tải ảnh mới (tối đa 5MB)
            </label>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6 max-w-xl">
          {/* Email (Readonly) */}
          <div>
            <Input
              label="Địa chỉ Email"
              type="email"
              value={profile.email}
              disabled
              className="bg-gray-50"
              onChange={() => {}}
            />
            <p className="mt-1 text-xs text-gray-500">
              Email dùng để đăng nhập và bảo mật nên không thể thay đổi
            </p>
          </div>

          {/* Full Name */}
          <div>
            <Input
              label="Họ và tên"
              value={formData.fullName}
              onChange={(e) => handleChange("fullName", e.target.value)}
              error={errors.fullName}
              placeholder="Nhập họ và tên của bạn"
            />
          </div>

          {/* Phone */}
          <div>
            <Input
              label="Số điện thoại"
              value={formData.phone}
              onChange={(e) => handleChange("phone", e.target.value)}
              error={errors.phone}
              placeholder="Nhập số điện thoại (tùy chọn)"
            />
          </div>

          {/* Address (Đồng bộ trực tiếp với Sổ địa chỉ chuẩn GHN) */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-sm font-medium text-gray-700">
                Địa chỉ nhận hàng mặc định
              </label>
              <Link
                href="/tai-khoan/dia-chi"
                className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 hover:underline"
              >
                {profile.address ? "Thay đổi địa chỉ (Chuẩn GHN) →" : "+ Thiết lập địa chỉ →"}
              </Link>
            </div>
            <div className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-lg border border-gray-200 bg-gray-50 text-sm text-gray-700">
              <MapPin className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>
                {profile.address ? (
                  profile.address
                ) : (
                  <span className="text-gray-400">
                    Chưa thiết lập địa chỉ nhận hàng. Hãy vào mục Địa chỉ để chọn Tỉnh/Quận/Phường chuẩn GHN.
                  </span>
                )}
              </span>
            </div>
            {profile.address && !profile.shippingRegion && (
              <p className="mt-1 text-xs text-amber-600">
                Địa chỉ cũ chưa gắn mã khu vực GHN — bấm &quot;Thay đổi địa chỉ&quot; để chọn Tỉnh/Quận/Phường chuẩn 1 lần cho mọi đơn hàng sau.
              </p>
            )}
          </div>

          {/* Actions */}
          <div className="pt-4 flex items-center gap-4">
            <Button
              type="submit"
              disabled={!isDirty || isSaving}
              className="min-w-[120px]"
            >
              {isSaving ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Đang lưu...
                </>
              ) : (
                "Lưu thay đổi"
              )}
            </Button>
            {isDirty && (
              <Button
                type="button"
                variant="outline"
                disabled={isSaving}
                onClick={handleCancel}
              >
                Hủy
              </Button>
            )}
          </div>
        </form>
      </Card>

      {/* KHỐI 2: ĐỔI MẬT KHẨU TÀI KHOẢN */}
      <Card className="p-6">
        <div className="flex items-center gap-2 mb-2">
          <Lock className="w-5 h-5 text-emerald-600" />
          <h2 className="text-xl font-bold text-gray-900">Đổi mật khẩu</h2>
        </div>
        <p className="text-sm text-gray-500 mb-6">
          Để bảo vệ tài khoản, vui lòng sử dụng mật khẩu mạnh có ít nhất 6 ký tự
        </p>

        <form onSubmit={handleChangePassword} className="space-y-5 max-w-xl">
          <div>
            <Input
              label="Mật khẩu hiện tại"
              type="password"
              value={passwordData.oldPassword}
              onChange={(e) =>
                setPasswordData({ ...passwordData, oldPassword: e.target.value })
              }
              placeholder="Nhập mật khẩu hiện tại..."
              required
            />
          </div>

          <div>
            <Input
              label="Mật khẩu mới"
              type="password"
              value={passwordData.newPassword}
              onChange={(e) =>
                setPasswordData({ ...passwordData, newPassword: e.target.value })
              }
              placeholder="Mật khẩu mới (ít nhất 6 ký tự)..."
              required
            />
          </div>

          <div>
            <Input
              label="Xác nhận mật khẩu mới"
              type="password"
              value={passwordData.confirmPassword}
              onChange={(e) =>
                setPasswordData({
                  ...passwordData,
                  confirmPassword: e.target.value,
                })
              }
              placeholder="Nhập lại mật khẩu mới..."
              required
            />
          </div>

          <div className="pt-2">
            <Button
              type="submit"
              disabled={isChangingPassword}
              className="min-w-[150px] bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              {isChangingPassword ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Đang xử lý...
                </>
              ) : (
                "Cập nhật mật khẩu"
              )}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}