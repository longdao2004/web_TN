"use client";
import React, { useEffect, useState } from "react";
import {
  ShieldCheck,
  Search,
  Clock,
  CheckCircle2,
  XCircle,
  Eye,
  X,
  Package,
  AlertCircle,
  Award,
} from "lucide-react";
import { productService } from "@/services/product.service";
import { certificateService } from "@/services/certificate.service";
import { formatProductCode } from "@/utils/order";
import { toast } from "sonner";

// Gợi ý nhanh lý do từ chối Sản phẩm
const QUICK_PRODUCT_REASONS = [
  "Thiếu mô tả chi tiết hoặc nguồn gốc xuất xứ chưa rõ ràng",
  "Hình ảnh sản phẩm không rõ nét hoặc không đúng với tên sản phẩm",
  "Thông tin ngày thu hoạch / hạn sử dụng không hợp lệ",
  "Phân loại vận chuyển không phù hợp với đặc tính bảo quản của nông sản",
];

// Gợi ý nhanh lý do từ chối Chứng nhận
const QUICK_CERT_REASONS = [
  "Ảnh giấy chứng nhận bị mờ, không đọc rõ số hiệu hoặc dấu mộc",
  "Chứng nhận đã hết hạn hiệu lực",
  "Tên cơ quan cấp hoặc sản phẩm trên giấy không khớp thông tin khai báo",
  "Thiếu ảnh chụp giấy chứng nhận hợp lệ",
];

// Dịch phân loại vận chuyển sang tiếng Việt dễ đọc khi Admin rà soát
const LOGISTICS_LABEL: Record<string, string> = {
  ULTRA_FRESH: "Siêu tươi sống (Bắt buộc Hỏa tốc)",
  CHILLED: "Bảo quản mát 2°C - 8°C (Chuỗi lạnh / Hỏa tốc)",
  DRY_STABLE: "Hàng khô / Dài ngày (Giao tiêu chuẩn)",
};

type MainSection = "PRODUCTS" | "CERTIFICATES";
type ModerationTab = "PENDING" | "APPROVED" | "REJECTED" | "ALL";

export default function AdminProductsModerationPage() {
  const [section, setSection] = useState<MainSection>("PRODUCTS");
  const [products, setProducts] = useState<any[]>([]);
  const [certificates, setCertificates] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<ModerationTab>("PENDING");
  const [searchTerm, setSearchTerm] = useState("");

  // State Modal duyệt Sản phẩm
  const [selectedProduct, setSelectedProduct] = useState<any | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [approveAttachedCerts, setApproveAttachedCerts] = useState(true);

  // State Modal duyệt Chứng nhận
  const [selectedCert, setSelectedCert] = useState<any | null>(null);
  const [certRejectReason, setCertRejectReason] = useState("");
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);

  // Tải song song toàn bộ Sản phẩm & Chứng nhận cần kiểm duyệt
  const fetchAll = async () => {
    try {
      setIsLoading(true);
      const [prodsData, certsData] = await Promise.all([
        productService.getProducts({ includeUnapproved: true }).catch(() => []),
        certificateService.getAllForAdmin().catch(() => []),
      ]);
      setProducts(Array.isArray(prodsData) ? prodsData : []);
      setCertificates(Array.isArray(certsData) ? certsData : []);
    } catch (error: any) {
      toast.error(error?.message || "Không thể tải dữ liệu kiểm duyệt");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, []);

  // Thống kê theo section đang xem
  const currentList = section === "PRODUCTS" ? products : certificates;
  const pendingCount = currentList.filter((i) => i.moderationStatus === "PENDING").length;
  const approvedCount = currentList.filter((i) => i.moderationStatus === "APPROVED").length;
  const rejectedCount = currentList.filter((i) => i.moderationStatus === "REJECTED").length;

  const totalPendingProducts = products.filter((p) => p.moderationStatus === "PENDING").length;
  const totalPendingCerts = certificates.filter((c) => c.moderationStatus === "PENDING").length;

  // Lọc danh sách Sản phẩm
  const filteredProducts = products.filter((p) => {
    const matchTab = activeTab === "ALL" || p.moderationStatus === activeTab;
    const term = searchTerm.trim().toLowerCase();
    const matchSearch =
      !term ||
      (p.name || "").toLowerCase().includes(term) ||
      (p.storeName || "").toLowerCase().includes(term) ||
      (p.origin || "").toLowerCase().includes(term) ||
      formatProductCode(p.name, p.id).toLowerCase().includes(term);
    return matchTab && matchSearch;
  });

  // Lọc danh sách Chứng nhận
  const filteredCerts = certificates.filter((c) => {
    const matchTab = activeTab === "ALL" || c.moderationStatus === activeTab;
    const term = searchTerm.trim().toLowerCase();
    const matchSearch =
      !term ||
      (c.name || "").toLowerCase().includes(term) ||
      (c.productName || "").toLowerCase().includes(term) ||
      (c.storeName || "").toLowerCase().includes(term) ||
      (c.issuer || "").toLowerCase().includes(term);
    return matchTab && matchSearch;
  });

  // Duyệt / Từ chối Sản phẩm
  const handleModerateProduct = async (action: "APPROVE" | "REJECT") => {
    if (!selectedProduct) return;
    if (action === "REJECT" && !rejectReason.trim()) {
      toast.error("Vui lòng nhập lý do từ chối để người bán biết cần chỉnh sửa gì!");
      return;
    }

    try {
      setIsSubmitting(true);
      await productService.moderateProduct(
        selectedProduct.id,
        action,
        action === "REJECT" ? rejectReason.trim() : undefined,
        action === "APPROVE" ? approveAttachedCerts : false,
      );
      toast.success(
        action === "APPROVE"
          ? `Đã phê duyệt sản phẩm "${selectedProduct.name}" lên hệ thống!`
          : `Đã từ chối sản phẩm "${selectedProduct.name}" và gửi email thông báo cho người bán.`,
      );
      setSelectedProduct(null);
      setRejectReason("");
      await fetchAll();
    } catch (error: any) {
      toast.error(error?.message || "Thao tác kiểm duyệt thất bại");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Duyệt / Từ chối Chứng nhận
  const handleModerateCert = async (action: "APPROVE" | "REJECT") => {
    if (!selectedCert) return;
    if (action === "REJECT" && !certRejectReason.trim()) {
      toast.error("Vui lòng nhập lý do từ chối chứng nhận!");
      return;
    }

    try {
      setIsSubmitting(true);
      await certificateService.moderateCertificate(
        selectedCert.id,
        action,
        action === "REJECT" ? certRejectReason.trim() : undefined,
      );
      toast.success(
        action === "APPROVE"
          ? `Đã phê duyệt chứng nhận "${selectedCert.name}" cho "${selectedCert.productName}"!`
          : `Đã từ chối chứng nhận "${selectedCert.name}" và gửi thông báo cho người bán.`,
      );
      setSelectedCert(null);
      setCertRejectReason("");
      await fetchAll();
    } catch (error: any) {
      toast.error(error?.message || "Thao tác kiểm duyệt thất bại");
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderStatusBadge = (status: string) => {
    if (status === "PENDING") {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-700">
          <Clock className="w-3.5 h-3.5" /> Chờ duyệt
        </span>
      );
    }
    if (status === "REJECTED") {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-100 text-rose-700">
          <XCircle className="w-3.5 h-3.5" /> Bị từ chối
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700">
        <CheckCircle2 className="w-3.5 h-3.5" /> Đã duyệt
      </span>
    );
  };

  if (isLoading) {
    return (
      <div className="p-8 flex flex-col items-center justify-center min-h-[400px] text-gray-500">
        <div className="w-8 h-8 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin mb-3" />
        <p className="text-sm font-medium">Đang tải dữ liệu kiểm duyệt...</p>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* TIÊU ĐỀ + CHUYỂN TAB CHÍNH (SẢN PHẨM / CHỨNG NHẬN) */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-emerald-600" />
            <h1 className="text-2xl font-bold text-gray-800">
              Kiểm duyệt Sản phẩm & Chứng nhận
            </h1>
          </div>
          <p className="text-gray-500 text-sm mt-0.5">
            Rà soát thông tin nông sản và xác thực hình ảnh giấy chứng nhận trước khi hiển thị lên sàn
          </p>
        </div>

        <div className="inline-flex bg-white p-1 rounded-xl border border-gray-200 shadow-sm self-start">
          <button
            onClick={() => {
              setSection("PRODUCTS");
              setActiveTab("PENDING");
              setSearchTerm("");
            }}
            className={`px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 transition cursor-pointer ${
              section === "PRODUCTS"
                ? "bg-emerald-600 text-white shadow-sm"
                : "text-gray-600 hover:bg-gray-50"
            }`}
          >
            <Package className="w-4 h-4" />
            Sản phẩm
            {totalPendingProducts > 0 && (
              <span className="inline-flex items-center justify-center min-w-5 h-5 px-1 text-[11px] leading-none rounded-full bg-amber-400 text-gray-900 font-bold">
                {totalPendingProducts}
              </span>
            )}
          </button>

          <button
            onClick={() => {
              setSection("CERTIFICATES");
              setActiveTab("PENDING");
              setSearchTerm("");
            }}
            className={`px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 transition cursor-pointer ${
              section === "CERTIFICATES"
                ? "bg-emerald-600 text-white shadow-sm"
                : "text-gray-600 hover:bg-gray-50"
            }`}
          >
            <Award className="w-4 h-4" />
            Chứng nhận
            {totalPendingCerts > 0 && (
              <span className="inline-flex items-center justify-center min-w-5 h-5 px-1 text-[11px] leading-none rounded-full bg-amber-400 text-gray-900 font-bold">
                {totalPendingCerts}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* 4 THẺ THỐNG KÊ NHANH */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-amber-100 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-gray-400 uppercase">Chờ kiểm duyệt</p>
            <p className="text-2xl font-bold text-amber-600 mt-1">{pendingCount}</p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
            <Clock className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-emerald-100 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-gray-400 uppercase">Đã phê duyệt</p>
            <p className="text-2xl font-bold text-emerald-600 mt-1">{approvedCount}</p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-rose-100 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-gray-400 uppercase">Bị từ chối</p>
            <p className="text-2xl font-bold text-rose-600 mt-1">{rejectedCount}</p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
            <XCircle className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-gray-400 uppercase">
              {section === "PRODUCTS" ? "Tổng sản phẩm" : "Tổng chứng nhận"}
            </p>
            <p className="text-2xl font-bold text-gray-800 mt-1">{currentList.length}</p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-gray-100 text-gray-600 flex items-center justify-center">
            {section === "PRODUCTS" ? (
              <Package className="w-5 h-5" />
            ) : (
              <Award className="w-5 h-5" />
            )}
          </div>
        </div>
      </div>

      {/* BỘ LỌC TRẠNG THÁI + Ô TÌM KIẾM */}
      <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              ["PENDING", `Chờ duyệt (${pendingCount})`],
              ["APPROVED", `Đã duyệt (${approvedCount})`],
              ["REJECTED", `Bị từ chối (${rejectedCount})`],
              ["ALL", `Tất cả (${currentList.length})`],
            ] as const
          ).map(([tabKey, label]) => (
            <button
              key={tabKey}
              onClick={() => setActiveTab(tabKey)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                activeTab === tabKey
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "bg-gray-50 text-gray-600 hover:bg-gray-100"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={
              section === "PRODUCTS"
                ? "Tìm tên SP, mã SP, tên shop..."
                : "Tìm tên chứng nhận, sản phẩm, shop..."
            }
            className="w-full pl-9 pr-3 py-2 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
          />
        </div>
      </div>

      {/* ==================== BẢNG 1: KIỂM DUYỆT SẢN PHẨM ==================== */}
      {section === "PRODUCTS" ? (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 border-b border-gray-100 text-xs font-semibold text-gray-500 uppercase">
                <tr>
                  <th className="p-4">Sản phẩm</th>
                  <th className="p-4">Gian hàng</th>
                  <th className="p-4">Danh mục & Xuất xứ</th>
                  <th className="p-4">Giá & Tồn kho</th>
                  <th className="p-4">Trạng thái</th>
                  <th className="p-4 text-center">Kiểm duyệt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {filteredProducts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-10 text-center text-gray-400">
                      Không có sản phẩm nào trong mục này.
                    </td>
                  </tr>
                ) : (
                  filteredProducts.map((product) => (
                    <tr key={product.id} className="hover:bg-gray-50/70 transition">
                      <td className="p-4">
                        <div className="flex items-center gap-3">
                          <img
                            src={product.image || "/images/products/cachuabi.avif"}
                            alt={product.name}
                            className="w-12 h-12 rounded-xl object-cover border border-gray-100 shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="font-semibold text-gray-900 truncate max-w-[220px]">
                              {product.name}
                            </p>
                            <p className="text-[11px] font-mono text-gray-400">
                              {formatProductCode(product.name, product.id)}
                            </p>
                            {product.moderationStatus === "REJECTED" && product.rejectReason && (
                              <p className="text-[11px] text-rose-600 mt-0.5 line-clamp-1">
                                Lý do: {product.rejectReason}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="p-4">
                        <p className="font-medium text-gray-800">{product.storeName}</p>
                        {product.storeOwnerName && (
                          <p className="text-xs text-gray-400">{product.storeOwnerName}</p>
                        )}
                      </td>

                      <td className="p-4">
                        <p className="text-gray-800">{product.category || "Chưa phân loại"}</p>
                        <p className="text-xs text-gray-400">Xuất xứ: {product.origin}</p>
                      </td>

                      <td className="p-4">
                        <p className="font-bold text-emerald-600">
                          {(product.price || 0).toLocaleString("vi-VN")}đ / {product.unit}
                        </p>
                        <p className="text-xs text-gray-400">Tồn: {product.stock}</p>
                      </td>

                      <td className="p-4">{renderStatusBadge(product.moderationStatus)}</td>

                      <td className="p-4 text-center">
                        <button
                          onClick={() => {
                            setSelectedProduct(product);
                            setRejectReason(product.rejectReason || "");
                            setApproveAttachedCerts(true);
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition cursor-pointer"
                        >
                          <Eye className="w-4 h-4" />
                          {product.moderationStatus === "PENDING" ? "Xem & Duyệt" : "Chi tiết"}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* ==================== BẢNG 2: KIỂM DUYỆT CHỨNG NHẬN ==================== */
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 border-b border-gray-100 text-xs font-semibold text-gray-500 uppercase">
                <tr>
                  <th className="p-4">Ảnh giấy CN</th>
                  <th className="p-4">Chứng nhận & Cơ quan cấp</th>
                  <th className="p-4">Sản phẩm & Gian hàng</th>
                  <th className="p-4">Hiệu lực</th>
                  <th className="p-4">Trạng thái</th>
                  <th className="p-4 text-center">Kiểm duyệt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {filteredCerts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-10 text-center text-gray-400">
                      Không có chứng nhận nào trong mục này.
                    </td>
                  </tr>
                ) : (
                  filteredCerts.map((cert) => (
                    <tr key={cert.id} className="hover:bg-gray-50/70 transition">
                      <td className="p-4">
                        {/* Chỉ render thẻ <img> khi imageUrl có giá trị hợp lệ để tránh lỗi Next.js src="" */}
                        {cert.imageUrl?.trim() ? (
                          <button
                            type="button"
                            onClick={() => setZoomImageUrl(cert.imageUrl)}
                            className="relative group w-14 h-14 rounded-xl overflow-hidden border border-gray-200 block cursor-pointer"
                            title="Bấm xem ảnh lớn"
                          >
                            <img
                              src={cert.imageUrl}
                              alt={cert.name}
                              className="w-full h-full object-cover"
                            />
                            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition flex items-center justify-center">
                              <Eye className="w-4 h-4 text-white" />
                            </div>
                          </button>
                        ) : (
                          <div className="w-14 h-14 rounded-xl border border-dashed border-gray-200 bg-gray-50 flex items-center justify-center text-[10px] text-gray-400 text-center px-1">
                            Chưa có ảnh
                          </div>
                        )}
                      </td>

                      <td className="p-4">
                        <p className="font-bold text-gray-900">{cert.name}</p>
                        <p className="text-xs text-gray-500 mt-0.5">
                          Cơ quan cấp: {cert.issuer || "Chưa cập nhật"}
                        </p>
                        {cert.moderationStatus === "REJECTED" && cert.rejectReason && (
                          <p className="text-[11px] text-rose-600 mt-0.5 line-clamp-1">
                            Lý do: {cert.rejectReason}
                          </p>
                        )}
                      </td>

                      <td className="p-4">
                        <p className="font-semibold text-emerald-700">{cert.productName}</p>
                        <p className="text-xs text-gray-500">{cert.storeName}</p>
                      </td>

                      <td className="p-4 text-xs text-gray-600">
                        <div>
                          Cấp:{" "}
                          {cert.issueDate
                            ? new Date(cert.issueDate).toLocaleDateString("vi-VN")
                            : "N/A"}
                        </div>
                        <div className="text-gray-400 mt-0.5">
                          Hạn:{" "}
                          {cert.expiryDate
                            ? new Date(cert.expiryDate).toLocaleDateString("vi-VN")
                            : "Chưa cập nhật"}
                        </div>
                      </td>

                      <td className="p-4">{renderStatusBadge(cert.moderationStatus)}</td>

                      <td className="p-4 text-center">
                        <button
                          onClick={() => {
                            setSelectedCert(cert);
                            setCertRejectReason(cert.rejectReason || "");
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition cursor-pointer"
                        >
                          <Eye className="w-4 h-4" />
                          {cert.moderationStatus === "PENDING" ? "Xem & Duyệt" : "Chi tiết"}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ==================== MODAL 1: DUYỆT SẢN PHẨM ==================== */}
      {selectedProduct && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-hidden flex flex-col shadow-2xl">
            <div className="p-5 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-gray-900">Hồ sơ Kiểm duyệt Sản phẩm</h2>
                <p className="text-xs text-gray-400 mt-0.5">
                  Mã SP: {formatProductCode(selectedProduct.name, selectedProduct.id)} • Cửa hàng:{" "}
                  {selectedProduct.storeName}
                </p>
              </div>
              <button
                onClick={() => setSelectedProduct(null)}
                className="p-2 text-gray-400 hover:text-gray-700 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-sm">
              <div className="flex flex-col sm:flex-row gap-4">
                <img
                  src={selectedProduct.image || "/images/products/cachuabi.avif"}
                  alt={selectedProduct.name}
                  className="w-28 h-28 rounded-xl object-cover border border-gray-100 shrink-0"
                />
                <div className="flex-1 space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base font-bold text-gray-900">{selectedProduct.name}</h3>
                    {renderStatusBadge(selectedProduct.moderationStatus)}
                  </div>
                  <p className="text-gray-600">
                    Danh mục: <strong>{selectedProduct.category || "Chưa cập nhật"}</strong> • Xuất xứ:{" "}
                    <strong>{selectedProduct.origin}</strong>
                  </p>
                  <p className="text-gray-600">
                    Giá niêm yết:{" "}
                    <strong className="text-emerald-600">
                      {(selectedProduct.price || 0).toLocaleString("vi-VN")}đ / {selectedProduct.unit}
                    </strong>{" "}
                    • Tồn kho: <strong>{selectedProduct.stock}</strong>
                  </p>
                  <p className="text-xs text-gray-600">
                    Phân loại vận chuyển:{" "}
                    <strong className="text-blue-700">
                      {LOGISTICS_LABEL[selectedProduct.logisticsTier] || selectedProduct.logisticsTier}
                    </strong>
                  </p>
                </div>
              </div>

              <div className="bg-gray-50 rounded-xl p-4 border border-gray-100">
                <p className="text-xs font-semibold text-gray-500 uppercase mb-1">Mô tả sản phẩm</p>
                <p className="text-gray-700 whitespace-pre-line">
                  {selectedProduct.description || "Người bán chưa nhập mô tả cho sản phẩm này."}
                </p>
              </div>

              {selectedProduct.batches?.[0] && (
                <div className="bg-emerald-50/60 rounded-xl p-4 border border-emerald-100 space-y-1">
                  <p className="text-xs font-semibold text-emerald-700 uppercase">
                    Thông tin lô hàng hiện tại
                  </p>
                  <p className="text-xs text-gray-700">
                    Ngày thu hoạch:{" "}
                    <strong>
                      {new Date(selectedProduct.batches[0].harvestDate).toLocaleDateString("vi-VN")}
                    </strong>{" "}
                    • Hạn sử dụng:{" "}
                    <strong>
                      {new Date(selectedProduct.batches[0].expiryDate).toLocaleDateString("vi-VN")}
                    </strong>
                  </p>
                  <p className="text-xs text-gray-700">
                    Quy cách: <strong>{selectedProduct.batches[0].specification || "Chưa nhập"}</strong> • Bảo quản:{" "}
                    <strong>{selectedProduct.batches[0].storageCondition || "Chưa nhập"}</strong>
                  </p>
                </div>
              )}

              {/* Chứng nhận đính kèm sản phẩm (có ảnh bấm phóng to & tùy chọn duyệt gộp) */}
              {selectedProduct.certificates?.length > 0 && (
                <div className="bg-blue-50/60 rounded-xl p-4 border border-blue-100 space-y-2.5">
                  <p className="text-xs font-semibold text-blue-700 uppercase">
                    Chứng nhận chất lượng đi kèm ({selectedProduct.certificates.length})
                  </p>
                  <div className="space-y-2">
                    {selectedProduct.certificates.map((c: any) => (
                      <div
                        key={c.id}
                        className="flex items-center justify-between gap-3 bg-white p-2.5 rounded-lg border border-blue-100"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {c.imageUrl && (
                            <img
                              src={c.imageUrl}
                              alt={c.name}
                              onClick={() => setZoomImageUrl(c.imageUrl)}
                              className="w-11 h-11 rounded-lg object-cover border border-gray-200 cursor-zoom-in shrink-0"
                              title="Bấm để xem ảnh lớn"
                            />
                          )}
                          <div className="text-xs min-w-0">
                            <p className="font-bold text-gray-800 truncate">{c.name}</p>
                            <p className="text-gray-500 truncate">
                              Cơ quan cấp: {c.issuer || "Chưa cập nhật"}
                            </p>
                            <p className="text-[11px] text-gray-400">
                              Cấp: {c.issueDate ? new Date(c.issueDate).toLocaleDateString("vi-VN") : "Chưa cập nhật"} • Hạn:{" "}
                              {c.expiryDate ? new Date(c.expiryDate).toLocaleDateString("vi-VN") : "Chưa cập nhật"}
                            </p>
                          </div>
                        </div>
                        {renderStatusBadge(c.moderationStatus || "APPROVED")}
                      </div>
                    ))}
                  </div>

                  {selectedProduct.certificates.some(
                    (c: any) => c.moderationStatus === "PENDING",
                  ) &&
                    selectedProduct.moderationStatus !== "APPROVED" && (
                      <label className="flex items-center gap-2 text-xs text-blue-900 font-medium pt-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={approveAttachedCerts}
                          onChange={(e) => setApproveAttachedCerts(e.target.checked)}
                          className="rounded border-blue-300 text-emerald-600"
                        />
                        Duyệt gộp luôn chứng nhận đang chờ đi kèm sản phẩm này
                      </label>
                    )}
                </div>
              )}

              {/* Nếu đã bị từ chối: chỉ hiển thị lý do từ chối và yêu cầu chờ Seller gửi lại */}
              {selectedProduct.moderationStatus === "REJECTED" ? (
                <div className="border-t border-gray-100 pt-4">
                  <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 space-y-1.5">
                    <p className="text-xs font-bold text-rose-700 uppercase flex items-center gap-1.5">
                      <XCircle className="w-4 h-4" />
                      Đã từ chối — Chờ người bán chỉnh sửa và gửi duyệt lại
                    </p>
                    <p className="text-sm text-rose-900">
                      <span className="font-semibold">Lý do: </span>
                      {selectedProduct.rejectReason || "Chưa ghi rõ lý do"}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="border-t border-gray-100 pt-4 space-y-2.5">
                  <label className="block text-xs font-semibold text-gray-700 uppercase flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 text-rose-500" />
                    Lý do từ chối (bắt buộc nếu chọn Từ chối)
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_PRODUCT_REASONS.map((reason) => (
                      <button
                        key={reason}
                        type="button"
                        onClick={() => setRejectReason(reason)}
                        className="text-[11px] px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-rose-50 hover:text-rose-700 text-gray-600 transition cursor-pointer"
                      >
                        + {reason}
                      </button>
                    ))}
                  </div>
                  <textarea
                    rows={2}
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="Nhập rõ thông tin còn thiếu hoặc sai để người bán chỉnh sửa..."
                    className="w-full p-3 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-400 resize-none"
                  />
                </div>
              )}
            </div>

            <div className="p-4 border-t border-gray-100 bg-gray-50 flex flex-wrap justify-end gap-3">
              {/* Đã bị từ chối -> bỏ hoàn toàn nút kiểm duyệt, chỉ giữ nút Đóng */}
              {selectedProduct.moderationStatus === "REJECTED" ? (
                <button
                  type="button"
                  onClick={() => setSelectedProduct(null)}
                  className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-gray-200 text-gray-700 hover:bg-gray-300 transition cursor-pointer"
                >
                  Đóng
                </button>
              ) : (
                <>
                  <button
                    onClick={() => handleModerateProduct("REJECT")}
                    disabled={isSubmitting}
                    className="px-4 py-2.5 rounded-xl text-sm font-semibold bg-rose-100 text-rose-700 hover:bg-rose-200 transition disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
                  >
                    <XCircle className="w-4 h-4" />
                    {selectedProduct.moderationStatus === "APPROVED"
                      ? "Gỡ khỏi sàn (Từ chối)"
                      : "Từ chối sản phẩm"}
                  </button>

                  {selectedProduct.moderationStatus !== "APPROVED" && (
                    <button
                      onClick={() => handleModerateProduct("APPROVE")}
                      disabled={isSubmitting}
                      className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700 transition shadow-sm disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Phê duyệt lên hệ thống
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL 2: DUYỆT CHỨNG NHẬN ==================== */}
      {selectedCert && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full max-h-[90vh] overflow-hidden flex flex-col shadow-2xl">
            <div className="p-5 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-gray-900">
                  Xác thực Chứng nhận Chất lượng
                </h2>
                <p className="text-xs text-gray-400 mt-0.5">
                  Sản phẩm: {selectedCert.productName} • Cửa hàng: {selectedCert.storeName}
                </p>
              </div>
              <button
                onClick={() => setSelectedCert(null)}
                className="p-2 text-gray-400 hover:text-gray-700 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-sm">
              {/* Ảnh giấy chứng nhận thật (bấm để xem toàn màn hình) */}
              <div className="bg-gray-50 rounded-xl p-3 border border-gray-200 text-center">
                {selectedCert.imageUrl?.trim() ? (
                  <>
                    <img
                      src={selectedCert.imageUrl}
                      alt={selectedCert.name}
                      onClick={() => setZoomImageUrl(selectedCert.imageUrl)}
                      className="max-h-64 mx-auto rounded-lg object-contain cursor-zoom-in"
                    />
                    <p className="text-[11px] text-gray-400 mt-2">
                      Bấm vào ảnh để phóng to kiểm tra dấu mộc & số hiệu
                    </p>
                  </>
                ) : (
                  <p className="text-xs text-gray-400 py-6">
                    Chứng nhận này chưa có ảnh đính kèm.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs bg-emerald-50/50 p-4 rounded-xl border border-emerald-100">
                <div>
                  <span className="text-gray-500">Tên chứng nhận:</span>
                  <p className="font-bold text-gray-900 text-sm mt-0.5">{selectedCert.name}</p>
                </div>
                <div>
                  <span className="text-gray-500">Trạng thái:</span>
                  <div className="mt-0.5">{renderStatusBadge(selectedCert.moderationStatus)}</div>
                </div>
                <div className="col-span-2">
                  <span className="text-gray-500">Cơ quan cấp:</span>
                  <p className="font-semibold text-gray-800 mt-0.5">
                    {selectedCert.issuer || "Chưa cập nhật"}
                  </p>
                </div>
                <div>
                  <span className="text-gray-500">Ngày cấp:</span>
                  <p className="font-semibold text-gray-800 mt-0.5">
                    {selectedCert.issueDate
                      ? new Date(selectedCert.issueDate).toLocaleDateString("vi-VN")
                      : "N/A"}
                  </p>
                </div>
                <div>
                  <span className="text-gray-500">Ngày hết hạn:</span>
                  <p className="font-semibold text-gray-800 mt-0.5">
                    {selectedCert.expiryDate
                      ? new Date(selectedCert.expiryDate).toLocaleDateString("vi-VN")
                      : "Chưa cập nhật"}
                  </p>
                </div>
              </div>

              {/* Nếu đã bị từ chối: chỉ hiển thị lý do từ chối và yêu cầu chờ Seller gửi lại */}
              {selectedCert.moderationStatus === "REJECTED" ? (
                <div className="border-t border-gray-100 pt-4">
                  <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 space-y-1.5">
                    <p className="text-xs font-bold text-rose-700 uppercase flex items-center gap-1.5">
                      <XCircle className="w-4 h-4" />
                      Đã từ chối — Chờ người bán cập nhật và gửi duyệt lại
                    </p>
                    <p className="text-sm text-rose-900">
                      <span className="font-semibold">Lý do: </span>
                      {selectedCert.rejectReason || "Chưa ghi rõ lý do"}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="border-t border-gray-100 pt-4 space-y-2.5">
                  <label className="block text-xs font-semibold text-gray-700 uppercase flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 text-rose-500" />
                    Lý do từ chối (bắt buộc nếu chọn Từ chối)
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_CERT_REASONS.map((reason) => (
                      <button
                        key={reason}
                        type="button"
                        onClick={() => setCertRejectReason(reason)}
                        className="text-[11px] px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-rose-50 hover:text-rose-700 text-gray-600 transition cursor-pointer"
                      >
                        + {reason}
                      </button>
                    ))}
                  </div>
                  <textarea
                    rows={2}
                    value={certRejectReason}
                    onChange={(e) => setCertRejectReason(e.target.value)}
                    placeholder="Nhập lý do từ chối để người bán tải lại ảnh/thông tin chính xác..."
                    className="w-full p-3 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-400 resize-none"
                  />
                </div>
              )}
            </div>

            <div className="p-4 border-t border-gray-100 bg-gray-50 flex flex-wrap justify-end gap-3">
              {/* Đã bị từ chối -> bỏ hoàn toàn nút kiểm duyệt, chỉ giữ nút Đóng */}
              {selectedCert.moderationStatus === "REJECTED" ? (
                <button
                  type="button"
                  onClick={() => setSelectedCert(null)}
                  className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-gray-200 text-gray-700 hover:bg-gray-300 transition cursor-pointer"
                >
                  Đóng
                </button>
              ) : (
                <>
                  <button
                    onClick={() => handleModerateCert("REJECT")}
                    disabled={isSubmitting}
                    className="px-4 py-2.5 rounded-xl text-sm font-semibold bg-rose-100 text-rose-700 hover:bg-rose-200 transition disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
                  >
                    <XCircle className="w-4 h-4" />
                    {selectedCert.moderationStatus === "APPROVED"
                      ? "Thu hồi / Từ chối"
                      : "Từ chối chứng nhận"}
                  </button>

                  {selectedCert.moderationStatus !== "APPROVED" && (
                    <button
                      onClick={() => handleModerateCert("APPROVE")}
                      disabled={isSubmitting}
                      className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700 transition shadow-sm disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Phê duyệt chứng nhận
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Lightbox phóng to ảnh giấy chứng nhận */}
      {zoomImageUrl && (
        <div
          onClick={() => setZoomImageUrl(null)}
          className="fixed inset-0 z-[60] bg-black/80 flex items-center justify-center p-4 cursor-zoom-out"
        >
          <img
            src={zoomImageUrl}
            alt="Phóng to ảnh giấy chứng nhận"
            className="max-w-4xl max-h-[88vh] rounded-xl shadow-2xl object-contain bg-white"
          />
        </div>
      )}
    </div>
  );
}
