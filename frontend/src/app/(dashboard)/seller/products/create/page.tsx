"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { 
  ArrowLeft, 
  UploadCloud, 
  Save, 
  Award, 
  Loader2, 
  ShieldCheck 
} from "lucide-react";
import { toast } from "sonner";

// Services gọi API Backend
import { storeService } from "@/services/store.service";
import { categoryService } from "@/services/category.service";
import { productService } from "@/services/product.service";
import { certificateService } from "@/services/certificate.service";

// ==========================================
// 1. DỮ LIỆU KHỞI TẠO MẶC ĐỊNH
// ==========================================
const INITIAL_PRODUCT_DATA = {
  name: "",
  description: "",
  origin: "", // Xuất xứ / Vùng trồng (VD: Lục Ngạn, Bắc Giang)
  unit: "kg",
  price: "",
  quantity: "",
  harvestDate: "",
  expiryDate: "",
  categoryId: "",
  specification: "",
  storageCondition: "",
  logisticsTier: "DRY_STABLE",
};

export default function CreateProductPage() {
  const router = useRouter();

  // ----------------------------------------
  // State quản lý thông tin sản phẩm và ảnh
  // ----------------------------------------
  const [formData, setFormData] = useState(INITIAL_PRODUCT_DATA);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string>("");

  // ----------------------------------------
  // State Chứng nhận (Đồng bộ đầy đủ 100% với trang Quản lý Chứng nhận)
  // ----------------------------------------
  const [certificateType, setCertificateType] = useState<string>(""); // Rỗng = Không có chứng nhận
  const [certificateIssuer, setCertificateIssuer] = useState<string>("");
  const [certificateIssueDate, setCertificateIssueDate] = useState<string>("");
  const [certificateExpiryDate, setCertificateExpiryDate] = useState<string>("");
  const [certificateImageFile, setCertificateImageFile] = useState<File | null>(null);
  const [certificateImagePreview, setCertificateImagePreview] = useState<string>("");

  // ----------------------------------------
  // State quản lý hệ thống (Store ID, Danh mục, Trạng thái lưu)
  // ----------------------------------------
  const [storeId, setStoreId] = useState("");
  const [categories, setCategories] = useState<any[]>([]);
  const [isInitializing, setIsInitializing] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  // ==========================================
  // 2. LẤY STORE ID & DANH MỤC TỰ ĐỘNG
  // ==========================================
  useEffect(() => {
    const fetchInitialData = async () => {
      try {
        setIsInitializing(true);
        const store = await storeService.getMyStore();
        setStoreId(store.id);

        const cats = await categoryService.getAllCategories();
        setCategories(cats);
        if (cats.length > 0) {
          setFormData((prev) => ({ ...prev, categoryId: cats[0].id }));
        }
      } catch (error: any) {
        console.error("Lỗi khởi tạo form:", error);
        toast.error("Không thể tải thông tin cửa hàng hoặc danh mục.");
      } finally {
        setIsInitializing(false);
      }
    };

    fetchInitialData();
  }, []);

  // ==========================================
  // 3. XỬ LÝ NHẬP LIỆU (HANDLERS)
  // ==========================================
  const handleProductChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        toast.error("Dung lượng ảnh không được vượt quá 5MB!");
        return;
      }
      setImageFile(file);
      setImagePreview(URL.createObjectURL(file));
    }
  };

  // ==========================================
  // 4. KIỂM TRA TÍNH HỢP LỆ (VALIDATION)
  // ==========================================
  const validateForm = (): boolean => {
    if (!storeId) {
      toast.error("Không tìm thấy thông tin cửa hàng của bạn!");
      return false;
    }
    if (!formData.name.trim()) {
      toast.error("Vui lòng nhập tên sản phẩm!");
      return false;
    }
    if (!formData.price || Number(formData.price) <= 0) {
      toast.error("Vui lòng nhập giá bán hợp lệ (> 0đ)!");
      return false;
    }
    if (!formData.quantity || Number(formData.quantity) <= 0) {
      toast.error("Vui lòng nhập số lượng tồn kho hợp lệ!");
      return false;
    }
    if (!formData.harvestDate) {
      toast.error("Vui lòng chọn ngày thu hoạch!");
      return false;
    }
    if (!formData.expiryDate) {
      toast.error("Vui lòng chọn hạn sử dụng!");
      return false;
    }
    // Kiểm tra ngày thu hoạch không ở tương lai và hạn sử dụng phải sau ngày thu hoạch
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    if (formData.harvestDate > todayStr) {
      toast.error("Ngày thu hoạch không được lớn hơn ngày hiện tại!");
      return false;
    }
    if (formData.expiryDate <= formData.harvestDate) {
      toast.error("Hạn sử dụng phải lớn hơn ngày thu hoạch!");
      return false;
    }
    if (!imageFile) {
      toast.error("Vui lòng chọn ít nhất 1 ảnh đại diện cho sản phẩm!");
      return false;
    }
    // Nếu có chọn loại chứng nhận -> bắt buộc nhập đủ Cơ quan cấp, Ngày cấp và Ngày hết hạn hợp lệ
    if (certificateType) {
      if (!certificateIssuer.trim()) {
        toast.error("Vui lòng nhập cơ quan cấp chứng nhận!");
        return false;
      }
      if (!certificateIssueDate || !certificateExpiryDate) {
        toast.error("Vui lòng chọn đầy đủ ngày cấp và ngày hết hạn của chứng nhận!");
        return false;
      }
      if (new Date(certificateExpiryDate) <= new Date(certificateIssueDate)) {
        toast.error("Ngày hết hạn chứng nhận phải lớn hơn ngày cấp!");
        return false;
      }
      // Bắt buộc tải ảnh giấy chứng nhận thật khi shop khai báo chứng nhận cho sản phẩm mới
      if (!certificateImageFile) {
        toast.error("Vui lòng tải lên ảnh chụp/scan giấy chứng nhận!");
        return false;
      }
    }
    return true;
  };

  // ==========================================
  // 5. LƯU SẢN PHẨM & TỰ ĐỘNG GẮN CHỨNG NHẬN
  // ==========================================
  const handleSubmit = async () => {
    if (!validateForm()) return;

    try {
      setIsSaving(true);

      // BƯỚC 1: Đóng gói thông tin sản phẩm gửi lên Backend
      const payload = new FormData();
      payload.append("name", formData.name.trim());
      payload.append("description", formData.description.trim());
      payload.append("origin", formData.origin.trim() || "Việt Nam");
      payload.append("unit", formData.unit || "kg");
      payload.append("price", formData.price);
      payload.append("quantity", formData.quantity);
      payload.append("harvestDate", new Date(formData.harvestDate).toISOString());
      payload.append("expiryDate", new Date(formData.expiryDate).toISOString());
      payload.append("specification", formData.specification.trim());
      payload.append("storageCondition", formData.storageCondition.trim());
      payload.append("logisticsTier", formData.logisticsTier || "DRY_STABLE");
      payload.append("categoryId", formData.categoryId);
      payload.append("storeId", storeId);
      payload.append("image", imageFile!);

      // Gọi API tạo sản phẩm
      const newProduct = await productService.createProduct(payload);

      // BƯỚC 2: NẾU CÓ CHỌN CHỨNG NHẬN, TỰ ĐỘNG TẠO VÀ ĐỒNG BỘ ĐẦY ĐỦ THÔNG TIN SANG QUẢN LÝ CHỨNG NHẬN
      if (certificateType && newProduct?.id) {
        try {
          const certFormData = new FormData();
          certFormData.append("productId", newProduct.id);
          certFormData.append("name", certificateType);
          certFormData.append("issuer", certificateIssuer.trim());
          certFormData.append(
            "issueDate",
            new Date(certificateIssueDate).toISOString(),
          );
          certFormData.append(
            "expiryDate",
            new Date(certificateExpiryDate).toISOString(),
          );
          if (certificateImageFile) {
            certFormData.append("image", certificateImageFile);
          }

          await certificateService.createCertificate(certFormData);
        } catch (certError: any) {
          console.error("Cảnh báo đính kèm chứng nhận:", certError);
          toast.warning("Đã tạo sản phẩm, nhưng chưa lưu được chứng nhận: " + (certError?.message || "Vui lòng thêm lại ở mục Chứng nhận"));
        }
      }

      toast.success(
        "Đã gửi sản phẩm thành công! Sản phẩm đang chờ Quản trị viên kiểm duyệt trước khi hiển thị.",
      );
      router.push("/seller/products"); // Chuyển về danh sách sản phẩm
    } catch (error: any) {
      console.error("Lỗi khi tạo sản phẩm:", error);
      toast.error(error.message || "Tạo sản phẩm thất bại. Vui lòng thử lại!");
    } finally {
      setIsSaving(false);
    }
  };

  if (isInitializing) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] text-gray-500">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-600 mb-2" />
        <p className="text-sm">Đang tải thông tin biểu mẫu...</p>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-5xl mx-auto">
      {/* ==================================================== */}
      {/* THANH TIÊU ĐỀ VÀ NÚT LƯU                             */}
      {/* ==================================================== */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-4">
          <Link
            href="/seller/products"
            className="p-2 hover:bg-gray-100 rounded-full transition"
            title="Quay lại danh sách"
          >
            <ArrowLeft className="w-5 h-5 text-gray-600" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-gray-800">Thêm sản phẩm mới</h1>
            <p className="text-gray-500 text-sm mt-1">
              Điền thông tin chi tiết để đăng bán nông sản của bạn
            </p>
          </div>
        </div>

        <button
          onClick={handleSubmit}
          disabled={isSaving}
          className="flex items-center justify-center gap-2 bg-emerald-600 text-white px-6 py-2.5 rounded-xl hover:bg-emerald-700 transition font-medium shadow-sm disabled:opacity-50"
        >
          {isSaving ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>Đang lưu sản phẩm...</span>
            </>
          ) : (
            <>
              <Save className="w-5 h-5" />
              <span>Lưu Sản Phẩm</span>
            </>
          )}
        </button>
      </div>

      {/* ==================================================== */}
      {/* KHUNG NỘI DUNG FORM 2 CỘT                            */}
      {/* ==================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* -------------------------------------------------- */}
        {/* CỘT TRÁI (Chiếm 2 phần)                            */}
        {/* -------------------------------------------------- */}
        <div className="lg:col-span-2 space-y-6">

          {/* 1. KHỐI THÔNG TIN CƠ BẢN */}
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
            <h2 className="text-lg font-semibold text-gray-800 mb-4">1. Thông tin cơ bản</h2>
            <div className="space-y-5">
              {/* Tên sản phẩm */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Tên sản phẩm nông sản <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  name="name"
                  value={formData.name}
                  onChange={handleProductChange}
                  placeholder="VD: Cam Canh Cao Phong, Vải thiều Lục Ngạn, Sữa tươi Mộc Châu..."
                  className="w-full px-4 py-2.5 text-gray-900 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none transition"
                />
              </div>

              {/* Danh mục & Xuất xứ */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Danh mục <span className="text-red-500">*</span>
                  </label>
                  <select
                    name="categoryId"
                    value={formData.categoryId}
                    onChange={handleProductChange}
                    className="w-full px-4 py-2.5 text-gray-900 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:bg-white focus:border-emerald-500 transition"
                  >
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Xuất xứ / Vùng trồng
                  </label>
                  <input
                    type="text"
                    name="origin"
                    value={formData.origin}
                    onChange={handleProductChange}
                    placeholder="VD: Lục Ngạn, Bắc Giang..."
                    className="w-full px-4 py-2.5 text-gray-900 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none transition"
                  />
                </div>
              </div>

              {/* Mô tả sản phẩm */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Mô tả chi tiết sản phẩm
                </label>
                <textarea
                  name="description"
                  value={formData.description}
                  onChange={handleProductChange}
                  rows={4}
                  placeholder="Mô tả về đặc điểm, hương vị, cách trồng trọt hoặc độ tươi ngon của nông sản..."
                  className="w-full px-4 py-2.5 text-gray-900 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none resize-none transition"
                />
              </div>
            </div>
          </div>

          {/* 2. KHỐI THÔNG TIN LÔ HÀNG NHẬP KHO */}
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
            <h2 className="text-lg font-semibold text-gray-800 mb-4">2. Thông tin Lô hàng nhập kho</h2>

            {/* Quy cách & Bảo quản */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-5">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Quy cách đóng gói
                </label>
                <input
                  type="text"
                  name="specification"
                  value={formData.specification}
                  onChange={handleProductChange}
                  placeholder="VD: Hộp 500g, Túi hút chân không 1kg..."
                  className="w-full px-4 py-2.5 text-gray-900 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none transition"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Điều kiện bảo quản
                </label>
                <input
                  type="text"
                  name="storageCondition"
                  value={formData.storageCondition}
                  onChange={handleProductChange}
                  placeholder="VD: Ngăn mát 2-8°C, nơi khô ráo thoáng mát..."
                  className="w-full px-4 py-2.5 text-gray-900 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none transition"
                />
              </div>
            </div>

            {/* Cấp độ bảo quản & vận chuyển (Tự động áp dụng gói giao hàng phù hợp khi khách thanh toán) */}
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                Cấp độ bảo quản & vận chuyển <span className="text-red-500">*</span>
              </label>
              <select
                name="logisticsTier"
                value={formData.logisticsTier}
                onChange={handleProductChange}
                className="w-full px-4 py-2.5 text-gray-900 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none transition"
              >
                <option value="DRY_STABLE">
                  Hàng khô / Bảo quản thường — Gạo, đồ sấy, hạt khô (Mở tất cả gói giao)
                </option>
                <option value="CHILLED">
                  Bảo quản mát (2°C - 8°C) — Trái cây tươi, sữa chua, bơ... (Chuỗi lạnh / Hỏa tốc)
                </option>
                <option value="ULTRA_FRESH">
                  Siêu tươi ngắn ngày — Thịt, cá, rau lá, sữa tươi... (Bắt buộc Giao Hỏa tốc)
                </option>
              </select>
              <p className="text-xs text-gray-500 mt-1">
                Hệ thống sẽ tự động chọn và khóa phương thức vận chuyển tương ứng ở trang thanh toán để bảo vệ độ tươi nông sản.
              </p>
            </div>

            {/* Số lượng, Ngày thu hoạch, Hạn sử dụng */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Số lượng (Tồn kho) <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  name="quantity"
                  min="1"
                  value={formData.quantity}
                  onChange={handleProductChange}
                  onWheel={(e) => e.currentTarget.blur()}
                  placeholder="VD: 100"
                  className="w-full px-4 py-2.5 text-gray-900 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none transition"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Ngày thu hoạch <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  name="harvestDate"
                  value={formData.harvestDate}
                  onChange={handleProductChange}
                  className="w-full px-4 py-2.5 text-gray-900 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none transition"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Hạn sử dụng <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  name="expiryDate"
                  value={formData.expiryDate}
                  onChange={handleProductChange}
                  className="w-full px-4 py-2.5 text-gray-900 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none transition"
                />
              </div>
            </div>
          </div>

          {/* 3. KHỐI CHỨNG NHẬN CHẤT LƯỢNG ĐƠN GIẢN HÓA (CHỈ CẦN LOẠI & CƠ QUAN) */}
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
            <div className="flex items-center gap-2.5 text-emerald-800 font-semibold text-lg mb-4">
              <Award className="w-5 h-5 text-emerald-600" />
              <h2>3. Chứng nhận chất lượng (Tùy chọn)</h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Loại chứng nhận */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Loại chứng nhận
                </label>
                <select
                  value={certificateType}
                  onChange={(e) => setCertificateType(e.target.value)}
                  className="w-full px-4 py-2.5 text-gray-900 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:bg-white focus:border-emerald-500 transition"
                >
                  <option value="">-- Không có chứng nhận --</option>
                  <option value="VietGAP">VietGAP (Thực hành nông nghiệp tốt VN)</option>
                  <option value="GlobalGAP">GlobalGAP (Tiêu chuẩn toàn cầu)</option>
                  <option value="Hữu cơ (Organic)">Hữu cơ (Organic / USDA)</option>
                  <option value="OCOP 3 Sao">OCOP 3 Sao</option>
                  <option value="OCOP 4 Sao">OCOP 4 Sao</option>
                  <option value="OCOP 5 Sao">OCOP 5 Sao</option>
                  <option value="HACCP">HACCP (An toàn thực phẩm)</option>
                </select>
              </div>

              {/* Cơ quan cấp */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Cơ quan / Tổ chức cấp {certificateType && <span className="text-red-500">*</span>}
                </label>
                <input
                  type="text"
                  disabled={!certificateType}
                  value={certificateIssuer}
                  onChange={(e) => setCertificateIssuer(e.target.value)}
                  placeholder={certificateType ? "VD: Chi cục Trồng trọt & BVTV..." : "Chọn loại chứng nhận trước"}
                  className="w-full px-4 py-2.5 text-gray-900 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none transition disabled:opacity-50 disabled:cursor-not-allowed"
                />
              </div>

              {/* Ngày cấp & Ngày hết hạn chứng nhận (đồng bộ 100% với trang Quản lý Chứng nhận) */}
              {certificateType && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Ngày cấp chứng nhận <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="date"
                      value={certificateIssueDate}
                      onChange={(e) => setCertificateIssueDate(e.target.value)}
                      className="w-full px-4 py-2.5 text-gray-900 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none transition"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Ngày hết hạn chứng nhận <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="date"
                      value={certificateExpiryDate}
                      onChange={(e) => setCertificateExpiryDate(e.target.value)}
                      className="w-full px-4 py-2.5 text-gray-900 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none transition"
                    />
                  </div>
                </>
              )}
              {/* Tải ảnh chụp/scan giấy chứng nhận (hiện khi có chọn loại chứng nhận) */}
              {certificateType && (
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Ảnh chụp / Scan giấy chứng nhận {certificateType}{" "}
                    <span className="text-red-500">*</span>
                  </label>
                  <label className="flex items-center gap-4 p-3 border-2 border-dashed border-gray-200 rounded-xl bg-gray-50 hover:border-emerald-400 hover:bg-emerald-50/30 cursor-pointer transition">
                    {certificateImagePreview ? (
                      <img
                        src={certificateImagePreview}
                        alt="Ảnh giấy chứng nhận"
                        className="w-20 h-20 rounded-lg object-cover border border-gray-200 shrink-0"
                      />
                    ) : (
                      <div className="w-14 h-14 rounded-lg bg-white border border-gray-200 flex items-center justify-center text-emerald-600 shrink-0">
                        <UploadCloud className="w-6 h-6" />
                      </div>
                    )}
                    <div className="text-xs text-gray-600">
                      <p className="font-semibold text-gray-800">
                        {certificateImageFile
                          ? certificateImageFile.name
                          : "Bấm để tải ảnh giấy chứng nhận (JPG, PNG)"}
                      </p>
                      <p className="text-gray-400 mt-0.5">
                        Ảnh minh chứng giúp Quản trị viên xác thực nhanh khi kiểm duyệt sản phẩm.
                      </p>
                    </div>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) {
                          setCertificateImageFile(f);
                          setCertificateImagePreview(URL.createObjectURL(f));
                        }
                      }}
                      className="hidden"
                    />
                  </label>
                </div>
              )}
            </div>

            {certificateType && (
              <p className="text-xs text-amber-700 mt-3 flex items-center gap-1.5 font-medium animate-in fade-in">
                <ShieldCheck className="w-4 h-4 shrink-0 text-amber-600" />
                Chứng nhận <strong>{certificateType}</strong> sẽ được gửi kèm để Quản trị viên kiểm duyệt trước khi hiển thị huy hiệu xác thực.
              </p>
            )}
          </div>

        </div>

        {/* -------------------------------------------------- */}
        {/* CỘT PHẢI (Chiếm 1 phần)                            */}
        {/* -------------------------------------------------- */}
        <div className="space-y-6">

          {/* 4. KHỐI GIÁ BÁN & ĐƠN VỊ TÍNH */}
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
            <h2 className="text-lg font-semibold text-gray-800 mb-4">Giá bán & Đơn vị</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Giá bán niêm yết (VNĐ) <span className="text-red-500">*</span>
                </label>
                <p className="text-xs text-gray-400 mb-2">Giá bán chính thức khi nông sản xuất vườn / lên kệ</p>
                <input
                  type="number"
                  name="price"
                  min="1000"
                  step="500"
                  value={formData.price}
                  onChange={handleProductChange}
                  onWheel={(e) => e.currentTarget.blur()}
                  placeholder="VD: 50000"
                  className="w-full px-4 py-2.5 text-gray-900 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none transition"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Đơn vị tính <span className="text-red-500">*</span>
                </label>
                <select
                  name="unit"
                  value={formData.unit}
                  onChange={handleProductChange}
                  className="w-full px-4 py-2.5 text-gray-900 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:bg-white focus:border-emerald-500 transition"
                >
                  <option value="kg">Kilogram (kg)</option>
                  <option value="hộp">Hộp</option>
                  <option value="bó">Bó</option>
                  <option value="mớ">Mớ</option>
                  <option value="quả">Quả</option>
                  <option value="thùng">Thùng</option>
                  <option value="lít">Lít</option>
                  <option value="túi">Túi</option>
                  <option value="khối">Khối</option>
                  <option value="Gói(khay500g)">Gói(khay500g)</option>
                  <option value="hộp(10 quả)">Hộp(10 quả)</option>
                  <option value="cây (500g)">Cây (500g)</option>
                </select>
              </div>
            </div>
          </div>

          {/* 5. KHỐI TẢI HÌNH ẢNH SẢN PHẨM */}
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
            <h2 className="text-lg font-semibold text-gray-800 mb-4">
              Hình ảnh sản phẩm <span className="text-red-500">*</span>
            </h2>
            <label className="relative h-64 w-full bg-gray-50 border-2 border-dashed border-gray-200 rounded-2xl flex flex-col items-center justify-center text-gray-400 hover:bg-gray-100 hover:border-emerald-500 cursor-pointer transition overflow-hidden">
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleImageChange}
              />
              {imagePreview ? (
                <img
                  src={imagePreview}
                  alt="Ảnh xem trước"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="flex flex-col items-center p-4 text-center">
                  <UploadCloud className="w-10 h-10 mb-3 text-emerald-600" />
                  <span className="text-sm font-medium text-gray-700">
                    Bấm để tải ảnh nông sản
                  </span>
                  <span className="text-xs text-gray-400 mt-1">
                    Hỗ trợ JPG, PNG, WEBP (Tối đa 5MB)
                  </span>
                </div>
              )}
            </label>
          </div>

        </div>

      </div>
    </div>
  );
}