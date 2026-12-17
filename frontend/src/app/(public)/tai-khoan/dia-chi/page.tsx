"use client";

import React, { useEffect, useState } from "react";
import { Button, Card } from "@/components/ui";
import { userService } from "@/services/user.service";
import { UserProfile } from "@/types/user";
import { toast } from "sonner";
import { Loader2, MapPin, Home } from "lucide-react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/store/auth.store";
import {
  shippingService,
  GhnProvince,
  GhnDistrict,
  GhnWard,
} from "@/services/shipping.service";
import {
  loadSavedShippingRegion,
  saveShippingRegion,
  composeFullAddress,
  inferRegionFromLegacyAddress,
} from "@/utils/shippingAddress";

export default function AddressPage() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const [streetDetail, setStreetDetail] = useState("");
  const [isEditing, setIsEditing] = useState(false);

  // Khu vực hành chính chuẩn GHN
  const [provinces, setProvinces] = useState<GhnProvince[]>([]);
  const [districts, setDistricts] = useState<GhnDistrict[]>([]);
  const [wards, setWards] = useState<GhnWard[]>([]);
  const [selectedProvinceId, setSelectedProvinceId] = useState<number | "">("");
  const [selectedDistrictId, setSelectedDistrictId] = useState<number | "">("");
  const [selectedWardCode, setSelectedWardCode] = useState<string>("");

  const { logout, fetchUser } = useAuthStore();
  const router = useRouter();

  const fetchProfile = async () => {
    try {
      const [data, provList] = await Promise.all([
        userService.getProfile(),
        shippingService.getProvinces().catch(() => [] as GhnProvince[]),
      ]);
      setProfile(data);
      setProvinces(provList);

      // Ưu tiên 1: Mã vùng GHN đã lưu trong Database (đồng bộ mọi máy/trình duyệt)
      if (data.shippingRegion) {
        setSelectedProvinceId(data.shippingRegion.provinceId);
        setSelectedDistrictId(data.shippingRegion.districtId);
        setSelectedWardCode(data.shippingRegion.wardCode);
        setStreetDetail(data.shippingRegion.streetDetail || data.address || "");
      } else {
        // Ưu tiên 2: LocalStorage hoặc tự dò khớp từ chuỗi địa chỉ cũ
        const savedRegion = loadSavedShippingRegion(data.id);
        if (savedRegion) {
          setSelectedProvinceId(savedRegion.provinceId);
          setSelectedDistrictId(savedRegion.districtId);
          setSelectedWardCode(savedRegion.wardCode);
          setStreetDetail(savedRegion.streetDetail || data.address || "");
        } else {
          setStreetDetail(data.address || "");
          if (data.address && provList.length > 0) {
            const inferred = await inferRegionFromLegacyAddress(data.address, provList);
            if (inferred?.provinceId) setSelectedProvinceId(inferred.provinceId);
            if (inferred?.districtId) setSelectedDistrictId(inferred.districtId);
            if (inferred?.wardCode) setSelectedWardCode(inferred.wardCode);
          }
        }
      }
    } catch (error: any) {
      if (error.message === "UNAUTHORIZED") {
        logout();
        toast.error("Phiên đăng nhập đã hết hạn");
        router.push("/dang-nhap");
      } else {
        toast.error("Không thể tải thông tin địa chỉ");
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchProfile();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!selectedProvinceId) {
      setDistricts([]);
      return;
    }
    shippingService
      .getDistricts(Number(selectedProvinceId))
      .then(setDistricts)
      .catch(() => setDistricts([]));
  }, [selectedProvinceId]);

  useEffect(() => {
    if (!selectedDistrictId) {
      setWards([]);
      return;
    }
    shippingService
      .getWards(Number(selectedDistrictId))
      .then(setWards)
      .catch(() => setWards([]));
  }, [selectedDistrictId]);

  const handleProvinceChange = (value: string) => {
    setSelectedProvinceId(value ? Number(value) : "");
    setSelectedDistrictId("");
    setSelectedWardCode("");
    setDistricts([]);
    setWards([]);
  };

  const handleDistrictChange = (value: string) => {
    setSelectedDistrictId(value ? Number(value) : "");
    setSelectedWardCode("");
    setWards([]);
  };

  const handleSave = async () => {
    if (!streetDetail.trim()) {
      toast.error("Vui lòng nhập địa chỉ cụ thể (số nhà, tên đường)");
      return;
    }

    const pName = provinces.find(
      (p) => p.provinceId === Number(selectedProvinceId),
    )?.provinceName;
    const dName = districts.find(
      (d) => d.districtId === Number(selectedDistrictId),
    )?.districtName;
    const wName = wards.find((w) => w.wardCode === selectedWardCode)?.wardName;

    const fullAddress = composeFullAddress(streetDetail, wName, dName, pName);

    setIsSaving(true);
    try {
      const hasFullRegion = Boolean(
        selectedProvinceId && selectedDistrictId && selectedWardCode,
      );
      const trimmedPhone = (profile?.phone || "").trim();
      const updatedProfile = await userService.updateProfile({
        fullName: profile?.fullName || "",
        // Không gửi phone rỗng "" để tránh lỗi trùng unique với tài khoản Google chưa cập nhật SĐT
        ...(trimmedPhone ? { phone: trimmedPhone } : {}),
        address: fullAddress,
        ...(hasFullRegion
          ? {
              provinceId: Number(selectedProvinceId),
              districtId: Number(selectedDistrictId),
              wardCode: selectedWardCode,
              streetDetail: streetDetail.trim(),
            }
          : {}),
      });

      if (
        profile?.id &&
        hasFullRegion &&
        pName &&
        dName &&
        wName
      ) {
        saveShippingRegion(profile.id, {
          provinceId: Number(selectedProvinceId),
          provinceName: pName,
          districtId: Number(selectedDistrictId),
          districtName: dName,
          wardCode: selectedWardCode,
          wardName: wName,
          streetDetail: streetDetail.trim(),
        });
      }

      setProfile(updatedProfile);
      await fetchUser();
      setIsEditing(false);
      toast.success("Cập nhật địa chỉ nhận hàng thành công");
    } catch {
      toast.error("Lỗi khi lưu địa chỉ. Vui lòng thử lại.");
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-[var(--color-primary)]" />
      </div>
    );
  }

  const hasAddress = Boolean(profile?.address && profile.address.trim());

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Địa chỉ nhận hàng</h1>
        {!isEditing && (
          <Button onClick={() => setIsEditing(true)}>
            {hasAddress ? "Chỉnh sửa địa chỉ" : "+ Thêm địa chỉ"}
          </Button>
        )}
      </div>

      {isEditing ? (
        <Card className="p-6 animate-in fade-in slide-in-from-bottom-4 duration-300">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">
            {hasAddress ? "Cập nhật địa chỉ mặc định" : "Thiết lập địa chỉ nhận hàng"}
          </h2>
          <div className="space-y-4 max-w-2xl">
            {provinces.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Tỉnh / Thành phố
                  </label>
                  <select
                    value={selectedProvinceId}
                    onChange={(e) => handleProvinceChange(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-gray-300 bg-white text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
                  >
                    <option value="">-- Chọn Tỉnh/TP --</option>
                    {provinces.map((p) => (
                      <option key={p.provinceId} value={p.provinceId}>
                        {p.provinceName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Quận / Huyện
                  </label>
                  <select
                    value={selectedDistrictId}
                    disabled={!selectedProvinceId}
                    onChange={(e) => handleDistrictChange(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-gray-300 bg-white text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] disabled:bg-gray-50 disabled:text-gray-400"
                  >
                    <option value="">-- Chọn Quận/Huyện --</option>
                    {districts.map((d) => (
                      <option key={d.districtId} value={d.districtId}>
                        {d.districtName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Phường / Xã
                  </label>
                  <select
                    value={selectedWardCode}
                    disabled={!selectedDistrictId}
                    onChange={(e) => setSelectedWardCode(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-gray-300 bg-white text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] disabled:bg-gray-50 disabled:text-gray-400"
                  >
                    <option value="">-- Chọn Phường/Xã --</option>
                    {wards.map((w) => (
                      <option key={w.wardCode} value={w.wardCode}>
                        {w.wardName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Địa chỉ chi tiết (Số nhà, tên đường, tòa nhà...)
              </label>
              <textarea
                className="w-full border border-gray-300 rounded-lg p-3 text-sm text-gray-900 bg-white focus:ring-2 focus:ring-[var(--color-primary)] focus:border-[var(--color-primary)] outline-none"
                rows={3}
                placeholder="Ví dụ: Số 55 khu tập thể xây dựng..."
                value={streetDetail}
                onChange={(e) => setStreetDetail(e.target.value)}
              />
            </div>

            <div className="flex gap-3">
              <Button
                onClick={handleSave}
                disabled={isSaving}
                className="min-w-[120px]"
              >
                {isSaving ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : null}
                Lưu địa chỉ
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  setIsEditing(false);
                }}
                disabled={isSaving}
              >
                Hủy
              </Button>
            </div>
          </div>
        </Card>
      ) : (
        <div className="grid gap-4">
          <div className="relative overflow-hidden bg-white border border-[var(--color-primary)]/30 rounded-xl p-5 shadow-sm hover:shadow-md transition-shadow">
            <div className="absolute top-0 right-0 w-2 h-full bg-[var(--color-primary)]"></div>

            <div className="flex items-start gap-4">
              <div className="p-3 bg-[var(--color-primary)]/10 text-[var(--color-primary)] rounded-full shrink-0">
                <Home className="w-6 h-6" />
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <h3 className="font-bold text-gray-900">{profile?.fullName}</h3>
                  <span className="text-xs font-medium px-2 py-0.5 bg-gray-100 text-gray-600 rounded-full">
                    Mặc định
                  </span>
                </div>
                <div className="text-sm text-gray-600 mb-1">
                  <span className="font-medium text-gray-700">Điện thoại:</span>{" "}
                  {profile?.phone || "Chưa cập nhật"}
                </div>
                <div className="text-sm text-gray-600 flex items-start gap-1">
                  <MapPin className="w-4 h-4 mt-0.5 shrink-0 text-gray-400" />
                  <span>
                    {profile?.address ||
                      "Bạn chưa thiết lập địa chỉ nhận hàng mặc định."}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
