"use client";
import React, { useState, useEffect } from 'react';
import { Save, UploadCloud, Eye, EyeOff, Loader2, ShieldCheck, KeyRound } from 'lucide-react';
import { storeService } from '@/services/store.service';
import { userService } from '@/services/user.service';
import {
  shippingService,
  GhnProvince,
  GhnDistrict,
  GhnWard,
} from '@/services/shipping.service';
import {
  composeFullAddress,
  inferRegionFromLegacyAddress,
} from '@/utils/shippingAddress';
import { toast } from 'sonner';

export default function SellerSettingsPage() {
  // --- State Thông tin Cửa hàng ---
  const [storeName, setStoreName] = useState('');
  const [description, setDescription] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [website, setWebsite] = useState('');
  const [address, setAddress] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  // Khu vực hành chính chuẩn GHN cho kho gửi hàng của cửa hàng
  const [provinces, setProvinces] = useState<GhnProvince[]>([]);
  const [districts, setDistricts] = useState<GhnDistrict[]>([]);
  const [wards, setWards] = useState<GhnWard[]>([]);
  const [selectedProvinceId, setSelectedProvinceId] = useState<number | ''>('');
  const [selectedDistrictId, setSelectedDistrictId] = useState<number | ''>('');
  const [selectedWardCode, setSelectedWardCode] = useState<string>('');
  
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string>('');

  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string>('');

  // --- State Đổi mật khẩu tài khoản Người bán ---
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showOldPassword, setShowOldPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  useEffect(() => {
    const fetchStoreData = async () => {
      setIsLoading(true);
      try {
        // Tải song song hồ sơ gian hàng & danh sách Tỉnh/TP chuẩn GHN
        const [store, provList] = await Promise.all([
          storeService.getMyStore(),
          shippingService.getProvinces().catch(() => [] as GhnProvince[]),
        ]);
        setProvinces(provList);
        setStoreName(store.name);
        setDescription(store.description || '');
        setPhone(store.phone || '');
        setEmail(store.email || '');
        setWebsite(store.website || '');

        // Khôi phục khu vực GHN đã lưu của cửa hàng (hoặc tự dò từ địa chỉ cũ)
        if (store.shippingRegion) {
          setSelectedProvinceId(store.shippingRegion.provinceId);
          setSelectedDistrictId(store.shippingRegion.districtId);
          setSelectedWardCode(store.shippingRegion.wardCode);
          setAddress(store.shippingRegion.streetDetail || store.address || '');
        } else {
          setAddress(store.address || '');
          if (store.address && provList.length > 0) {
            const inferred = await inferRegionFromLegacyAddress(
              store.address,
              provList,
            );
            if (inferred?.provinceId) setSelectedProvinceId(inferred.provinceId);
            if (inferred?.districtId) setSelectedDistrictId(inferred.districtId);
            if (inferred?.wardCode) setSelectedWardCode(inferred.wardCode);
          }
        }
        
        if (store.logoUrl) {
          setLogoPreview(store.logoUrl);
        }
        if (store.coverUrl) {
          setCoverPreview(store.coverUrl);
        }
      } catch (error) {
        console.error('Lỗi khi lấy thông tin cửa hàng:', error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchStoreData();
  }, []);

  // Nạp Quận/Huyện khi chủ shop chọn Tỉnh/TP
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

  // Nạp Phường/Xã khi chủ shop chọn Quận/Huyện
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
    setSelectedProvinceId(value ? Number(value) : '');
    setSelectedDistrictId('');
    setSelectedWardCode('');
    setDistricts([]);
    setWards([]);
  };

  const handleDistrictChange = (value: string) => {
    setSelectedDistrictId(value ? Number(value) : '');
    setSelectedWardCode('');
    setWards([]);
  };

  const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setLogoFile(file);
      setLogoPreview(URL.createObjectURL(file));
    }
  };

  const handleCoverChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setCoverFile(file);
      setCoverPreview(URL.createObjectURL(file));
    }
  };

  // Lưu thông tin cửa hàng (kèm kiểm tra trường bắt buộc và mã khu vực GHN của kho gửi hàng)
  const handleSave = async () => {
    if (!storeName.trim()) {
      toast.error("Vui lòng nhập tên cửa hàng!");
      return;
    }
    if (!address.trim()) {
      toast.error("Vui lòng nhập địa chỉ vườn / kho gửi hàng!");
      return;
    }
    if (!phone.trim()) {
      toast.error("Vui lòng nhập số điện thoại liên hệ của cửa hàng!");
      return;
    }

    try {
      setIsSaving(true);

      const pName = provinces.find(
        (p) => p.provinceId === Number(selectedProvinceId),
      )?.provinceName;
      const dName = districts.find(
        (d) => d.districtId === Number(selectedDistrictId),
      )?.districtName;
      const wName = wards.find((w) => w.wardCode === selectedWardCode)?.wardName;
      const fullAddress = composeFullAddress(address, wName, dName, pName);

      const formData = new FormData();
      formData.append('name', storeName);
      formData.append('description', description);
      formData.append('phone', phone);
      formData.append('email', email);
      formData.append('website', website);
      formData.append('address', fullAddress);

      // Gửi kèm mã Quận/Phường GHN nếu chủ shop đã chọn đủ để tính cước ship chính xác từ kho shop
      if (selectedProvinceId && selectedDistrictId && selectedWardCode) {
        formData.append('provinceId', String(selectedProvinceId));
        formData.append('districtId', String(selectedDistrictId));
        formData.append('wardCode', selectedWardCode);
        formData.append('streetDetail', address.trim());
      }

      if (logoFile) {
        formData.append('logo', logoFile);
      }
      if (coverFile) {
        formData.append('cover', coverFile);
      }

      await storeService.updateMyStore(formData);
      toast.success("Cập nhật thông tin cửa hàng thành công!");
    } catch (error: any) {
      toast.error(error.message || "Cập nhật thất bại. Vui lòng thử lại!");
    } finally {
      setIsSaving(false);
    }
  };

  // Xử lý đổi mật khẩu tài khoản
  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!oldPassword || !newPassword || !confirmPassword) {
      toast.error("Vui lòng điền đầy đủ các thông tin mật khẩu");
      return;
    }

    if (newPassword.length < 6) {
      toast.error("Mật khẩu mới phải có tối thiểu 6 ký tự");
      return;
    }

    if (newPassword !== confirmPassword) {
      toast.error("Mật khẩu xác nhận không khớp với mật khẩu mới");
      return;
    }

    if (oldPassword === newPassword) {
      toast.error("Mật khẩu mới không được trùng với mật khẩu hiện tại");
      return;
    }

    try {
      setIsChangingPassword(true);
      await userService.changePassword({ oldPassword, newPassword });
      toast.success("Đổi mật khẩu tài khoản thành công!");
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (error: any) {
      toast.error(error.message || "Đổi mật khẩu thất bại. Vui lòng kiểm tra lại mật khẩu cũ!");
    } finally {
      setIsChangingPassword(false);
    }
  };

  if (isLoading) {
    return <div className="p-6">Đang tải thông tin cửa hàng...</div>;
  }

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-gray-800">Cài đặt Cửa hàng & Tài khoản</h1>
        <p className="text-gray-500 mt-1">Quản lý thông tin hiển thị gian hàng và bảo mật tài khoản người bán</p>
      </div>

      {/* Card 1: Thông tin Cửa hàng */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="p-8 space-y-8">
          
          <div>
            <h2 className="text-lg font-semibold text-gray-800 mb-4">1. Hình ảnh Cửa hàng</h2>
            <div className="flex flex-col sm:flex-row gap-6">
              <div className="flex-1">
                <label className="block text-sm font-medium text-gray-700 mb-2">Ảnh đại diện (Logo)</label>
                <label className="h-32 w-32 bg-gray-50 border-2 border-dashed border-gray-200 rounded-2xl flex flex-col items-center justify-center text-gray-400 hover:bg-gray-100 hover:border-emerald-500 cursor-pointer transition relative overflow-hidden">
                  {logoPreview ? (
                    <img src={logoPreview} alt="Logo Cửa Hàng" className="w-full h-full object-cover" />
                  ) : (
                    <>
                      <UploadCloud className="w-6 h-6 mb-2" />
                      <span className="text-xs font-medium">Tải ảnh lên</span>
                    </>
                  )}
                  <input type="file" accept="image/*" onChange={handleLogoChange} className="hidden" />
                </label>
              </div>
              <div className="flex-[2]">
                <label className="block text-sm font-medium text-gray-700 mb-2">Ảnh bìa (Banner)</label>
                <label className="h-32 w-full bg-gray-50 border-2 border-dashed border-gray-200 rounded-2xl flex flex-col items-center justify-center text-gray-400 hover:bg-gray-100 hover:border-emerald-500 cursor-pointer transition relative overflow-hidden">
                  {coverPreview ? (
                    <img src={coverPreview} alt="Cover Cửa Hàng" className="w-full h-full object-cover" />
                  ) : (
                    <>
                      <UploadCloud className="w-6 h-6 mb-2" />
                      <span className="text-xs font-medium">Tải ảnh lên</span>
                    </>
                  )}
                  <input type="file" accept="image/*" onChange={handleCoverChange} className="hidden" />
                </label>
              </div>
            </div>
          </div>

          <hr className="border-gray-100" />

          <div>
            <h2 className="text-lg font-semibold text-gray-800 mb-4">2. Thông tin cửa hàng</h2>
            <div className="grid grid-cols-1 gap-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Tên Cửa hàng *</label>
                <input
                  type="text"
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  className="w-full px-4 py-2.5 text-gray-900 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none transition"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Mô tả ngắn gọn</label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-4 py-2.5 text-gray-900 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none resize-none transition"
                />
              </div>
            </div>
          </div>

          <hr className="border-gray-100" />

          <div>
            <h2 className="text-lg font-semibold text-gray-900 mb-4">3. Thông tin Liên hệ & Địa chỉ kho gửi hàng</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              {/* 3 ô chọn khu vực kho gửi hàng chuẩn GHN để tính phí ship theo đúng khoảng cách */}
              {provinces.length > 0 && (
                <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">
                      Tỉnh / Thành phố (Kho gửi)
                    </label>
                    <select
                      value={selectedProvinceId}
                      onChange={(e) => handleProvinceChange(e.target.value)}
                      className="w-full h-11 px-3 text-sm text-gray-900 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none"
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
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">
                      Quận / Huyện
                    </label>
                    <select
                      value={selectedDistrictId}
                      disabled={!selectedProvinceId}
                      onChange={(e) => handleDistrictChange(e.target.value)}
                      className="w-full h-11 px-3 text-sm text-gray-900 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none disabled:opacity-50"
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
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">
                      Phường / Xã
                    </label>
                    <select
                      value={selectedWardCode}
                      disabled={!selectedDistrictId}
                      onChange={(e) => setSelectedWardCode(e.target.value)}
                      className="w-full h-11 px-3 text-sm text-gray-900 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none disabled:opacity-50"
                    >
                      <option value="">-- Chọn Phường/Xã --</option>
                      {wards.map((w) => (
                        <option key={w.wardCode} value={w.wardCode}>
                          {w.wardName}
                        </option>
                      ))}
                    </select>
                  </div>

                  <p className="sm:col-span-3 text-xs text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-lg px-3 py-2">
                    GHN sẽ dựa vào khu vực kho gửi hàng này để tính cước vận chuyển chính xác tới địa chỉ của từng người mua.
                  </p>
                </div>
              )}

              <div className="sm:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Địa chỉ chi tiết vườn / kho gửi hàng <span className="text-red-500">*</span>
                </label>
                <input 
                  type="text" 
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="VD: Số 12, Thôn 2, đường Xuân Thủy..."
                  className="w-full px-4 py-2.5 text-gray-900 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none transition" 
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Số điện thoại *</label>
                <input 
                  type="text" 
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Nhập số điện thoại"
                  className="w-full px-4 py-2.5 text-gray-900 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none transition" 
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Email hỗ trợ</label>
                <input 
                  type="email" 
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Nhập email hỗ trợ"
                  className="w-full px-4 py-2.5 text-gray-900 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none transition" 
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-2">Website / Trang giới thiệu</label>
                <input 
                  type="text" 
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  placeholder="https://cuahangcuaban.vn"
                  className="w-full px-4 py-2.5 text-gray-900 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none transition" 
                />
              </div>
            </div>
          </div>

        </div>

        <div className="bg-gray-50 p-6 border-t border-gray-100 flex justify-end">
          <button
            onClick={handleSave}
            disabled={isSaving}
            className="flex items-center gap-2 bg-emerald-600 text-white px-6 py-2.5 rounded-xl hover:bg-emerald-700 font-medium transition shadow-sm disabled:opacity-50"
          >
            <Save className="w-5 h-5" />
            {isSaving ? "Đang xử lý..." : "Lưu thay đổi cửa hàng"}
          </button>
        </div>
      </div>

      {/* Card 2: Bảo mật & Đổi mật khẩu tài khoản Người bán */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="p-8">
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-xl">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-gray-900">Bảo mật & Đổi mật khẩu</h2>
              <p className="text-sm text-gray-500">Cập nhật mật khẩu định kỳ để bảo vệ gian hàng và dữ liệu kinh doanh của bạn</p>
            </div>
          </div>

          <form onSubmit={handleChangePassword} className="mt-6 space-y-5 max-w-xl">
            {/* Mật khẩu hiện tại */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                Mật khẩu hiện tại <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <input
                  type={showOldPassword ? "text" : "password"}
                  value={oldPassword}
                  onChange={(e) => setOldPassword(e.target.value)}
                  placeholder="Nhập mật khẩu đang dùng"
                  required
                  className="w-full px-4 py-2.5 pr-11 text-gray-900 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none transition"
                />
                <button
                  type="button"
                  onClick={() => setShowOldPassword(!showOldPassword)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  {showOldPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Mật khẩu mới */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                Mật khẩu mới <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <input
                  type={showNewPassword ? "text" : "password"}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Tối thiểu 6 ký tự"
                  required
                  className="w-full px-4 py-2.5 pr-11 text-gray-900 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none transition"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword(!showNewPassword)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Xác nhận mật khẩu mới */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                Xác nhận mật khẩu mới <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <input
                  type={showConfirmPassword ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Nhập lại mật khẩu mới"
                  required
                  className="w-full px-4 py-2.5 pr-11 text-gray-900 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none transition"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={isChangingPassword}
                className="flex items-center gap-2 bg-emerald-600 text-white px-6 py-2.5 rounded-xl hover:bg-emerald-700 font-medium transition shadow-sm disabled:opacity-50"
              >
                {isChangingPassword ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Đang đổi mật khẩu...
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    Đổi mật khẩu
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}