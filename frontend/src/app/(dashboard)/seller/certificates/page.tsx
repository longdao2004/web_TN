"use client";
import React, { useState, useEffect } from "react";
import {
  Plus,
  X,
  Award,
  Edit,
  Trash2,
  UploadCloud,
  Eye,
} from "lucide-react";
import { storeService } from "@/services/store.service";
import { productService } from "@/services/product.service";
import { certificateService } from "@/services/certificate.service";
import { toast } from "sonner";

export default function SellerCertificatesPage() {
  const [isLoading, setIsLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Danh sách sản phẩm & tất cả chứng nhận của cửa hàng
  const [products, setProducts] = useState<any[]>([]);
  const [certificates, setCertificates] = useState<any[]>([]);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);

  // Dữ liệu form THÊM MỚI
  const [formData, setFormData] = useState({
    productId: "",
    name: "",
    issuer: "",
    issueDate: "",
    expiryDate: "",
  });
  const [createImageFile, setCreateImageFile] = useState<File | null>(null);
  const [createImagePreview, setCreateImagePreview] = useState<string>("");

  // Dữ liệu form SỬA
  const [editingCert, setEditingCert] = useState<any | null>(null);
  const [editFormData, setEditFormData] = useState({
    name: "",
    issuer: "",
    issueDate: "",
    expiryDate: "",
  });
  const [editImageFile, setEditImageFile] = useState<File | null>(null);
  const [editImagePreview, setEditImagePreview] = useState<string>("");

  // 1. Hàm tải dữ liệu sản phẩm và chứng nhận của cửa hàng
  const fetchData = async () => {
    try {
      setIsLoading(true);
      const store = await storeService.getMyStore();
      if (!store?.id) {
        setProducts([]);
        setCertificates([]);
        return;
      }
      const prods = await productService.getProducts({
        storeId: store.id,
        includeUnapproved: true,
      });
      setProducts(prods);

      const allCerts: any[] = [];
      prods.forEach((p: any) => {
        if (p.certificates && p.certificates.length > 0) {
          p.certificates.forEach((c: any) => {
            allCerts.push({ ...c, productName: p.name });
          });
        }
      });

      allCerts.sort(
        (a, b) =>
          new Date(b.issueDate || b.createdAt || 0).getTime() -
          new Date(a.issueDate || a.createdAt || 0).getTime(),
      );
      setCertificates(allCerts);

      if (prods.length > 0) {
        setFormData((prev) => ({
          ...prev,
          productId: prev.productId || prods[0].id,
        }));
      }
    } catch (error) {
      console.error("Lỗi tải chứng nhận:", error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleChange = (e: any) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleEditChange = (e: any) => {
    const { name, value } = e.target;
    setEditFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleCreateImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setCreateImageFile(file);
      setCreateImagePreview(URL.createObjectURL(file));
    }
  };

  const handleEditImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setEditImageFile(file);
      setEditImagePreview(URL.createObjectURL(file));
    }
  };

  // 2. Thêm Chứng nhận mới (gửi FormData để hỗ trợ upload ảnh giấy chứng nhận thật)
  const handleSubmit = async () => {
    if (
      !formData.productId ||
      !formData.name.trim() ||
      !formData.issuer.trim() ||
      !formData.issueDate ||
      !formData.expiryDate
    ) {
      return toast.error("Vui lòng điền đủ các thông tin bắt buộc!");
    }

    if (new Date(formData.expiryDate) <= new Date(formData.issueDate)) {
      return toast.error("Ngày hết hạn chứng nhận phải lớn hơn ngày cấp!");
    }

    // Bắt buộc tải ảnh chụp/scan giấy chứng nhận thật khi nộp chứng nhận mới
    if (!createImageFile) {
      return toast.error("Vui lòng tải lên ảnh chụp hoặc bản scan giấy chứng nhận!");
    }

    try {
      setIsSubmitting(true);
      const payload = new FormData();
      payload.append("productId", formData.productId);
      payload.append("name", formData.name.trim());
      payload.append("issuer", formData.issuer.trim());
      payload.append("issueDate", new Date(formData.issueDate).toISOString());
      payload.append("expiryDate", new Date(formData.expiryDate).toISOString());
      if (createImageFile) {
        payload.append("image", createImageFile);
      }

      await certificateService.createCertificate(payload);
      toast.success(
        "Đã gửi chứng nhận thành công! Chứng nhận đang chờ Quản trị viên kiểm duyệt.",
      );
      setIsModalOpen(false);
      setFormData((prev) => ({
        ...prev,
        name: "",
        issuer: "",
        issueDate: "",
        expiryDate: "",
      }));
      setCreateImageFile(null);
      setCreateImagePreview("");
      fetchData();
    } catch (error: any) {
      toast.error("Lỗi: " + error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  // 3. Mở Modal Sửa chứng nhận
  const handleOpenEditModal = (cert: any) => {
    setEditingCert(cert);
    setEditFormData({
      name: cert.name || "",
      issuer: cert.issuer || "",
      issueDate: cert.issueDate
        ? new Date(cert.issueDate).toISOString().split("T")[0]
        : "",
      expiryDate: cert.expiryDate
        ? new Date(cert.expiryDate).toISOString().split("T")[0]
        : "",
    });
    setEditImageFile(null);
    setEditImagePreview(cert.imageUrl || "");
    setIsEditModalOpen(true);
  };

  // 4. Lưu cập nhật Chứng nhận (bắt buộc đủ cơ quan cấp, ngày cấp, ngày hết hạn & gửi duyệt lại)
  const handleUpdateCertificate = async () => {
    if (!editingCert) return;
    if (
      !editFormData.name.trim() ||
      !editFormData.issuer.trim() ||
      !editFormData.issueDate ||
      !editFormData.expiryDate
    ) {
      return toast.error(
        "Vui lòng điền đủ tên chứng nhận, cơ quan cấp, ngày cấp và ngày hết hạn!",
      );
    }

    if (new Date(editFormData.expiryDate) <= new Date(editFormData.issueDate)) {
      return toast.error("Ngày hết hạn chứng nhận phải lớn hơn ngày cấp!");
    }

    // Bắt buộc tải ảnh giấy chứng nhận thật nếu chứng nhận cũ chưa có ảnh
    if (!editImageFile && !editImagePreview) {
      return toast.error(
        "Vui lòng tải lên ảnh chụp hoặc bản scan giấy chứng nhận!",
      );
    }

    try {
      setIsSubmitting(true);
      const payload = new FormData();
      payload.append("name", editFormData.name.trim());
      payload.append("issuer", editFormData.issuer.trim());
      payload.append("issueDate", new Date(editFormData.issueDate).toISOString());
      if (editFormData.expiryDate) {
        payload.append(
          "expiryDate",
          new Date(editFormData.expiryDate).toISOString(),
        );
      }
      if (editImageFile) {
        payload.append("image", editImageFile);
      }

      await certificateService.updateCertificate(editingCert.id, payload);
      toast.success(
        "Đã cập nhật chứng nhận và gửi lại để Quản trị viên kiểm duyệt!",
      );
      setIsEditModalOpen(false);
      setEditingCert(null);
      setEditImageFile(null);
      setEditImagePreview("");
      fetchData();
    } catch (error: any) {
      toast.error("Lỗi: " + error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  // 5. Xóa Chứng nhận
  const handleDeleteCertificate = async (
    certId: string,
    certName: string,
    productName: string,
  ) => {
    if (
      !confirm(
        `Bạn có chắc chắn muốn xóa chứng nhận "${certName}" của sản phẩm "${productName}" không?`,
      )
    ) {
      return;
    }

    try {
      await certificateService.deleteCertificate(certId);
      toast.success("Xóa chứng nhận thành công!");
      fetchData();
    } catch (error: any) {
      toast.error(
        "Lỗi xóa: " + (error.message || "Không thể xóa chứng nhận này"),
      );
    }
  };

  // Hiển thị badge trạng thái kiểm duyệt của chứng nhận
  const renderStatusBadge = (status?: string) => {
    if (status === "PENDING") {
      return (
        <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-700">
          ⏳ Chờ duyệt
        </span>
      );
    }
    if (status === "REJECTED") {
      return (
        <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-100 text-rose-700">
          ❌ Bị từ chối
        </span>
      );
    }
    return (
      <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700">
        ✅ Đã duyệt
      </span>
    );
  };

  if (isLoading)
    return <div className="p-6">Đang tải danh sách Chứng nhận...</div>;

  return (
    <div className="p-6 relative">
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">
            Quản lý Chứng nhận
          </h1>
          <p className="text-gray-500 mt-1">
            Nộp hồ sơ và ảnh giấy chứng nhận chất lượng để Quản trị viên xác thực trước khi hiển thị
          </p>
        </div>
        <button
          onClick={() => setIsModalOpen(true)}
          className="flex items-center gap-2 bg-emerald-600 text-white px-4 py-2.5 rounded-lg hover:bg-emerald-700 transition font-medium shadow-sm self-start sm:self-auto cursor-pointer"
        >
          <Plus className="w-5 h-5" />
          Thêm chứng nhận mới
        </button>
      </div>

      {/* BẢNG DANH SÁCH CHỨNG NHẬN */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left whitespace-nowrap">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>
                <th className="p-4 font-semibold text-gray-600">Ảnh giấy CN</th>
                <th className="p-4 font-semibold text-gray-600">Sản phẩm</th>
                <th className="p-4 font-semibold text-gray-600">Tên Chứng nhận</th>
                <th className="p-4 font-semibold text-gray-600">Cơ quan cấp</th>
                <th className="p-4 font-semibold text-gray-600">Hiệu lực</th>
                <th className="p-4 font-semibold text-gray-600">Trạng thái</th>
                <th className="p-4 font-semibold text-gray-600 text-center">
                  Thao tác
                </th>
              </tr>
            </thead>
            <tbody>
              {certificates.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-6 text-center text-gray-500">
                    Chưa có chứng nhận nào.
                  </td>
                </tr>
              ) : (
                certificates.map((cert) => (
                  <tr
                    key={cert.id}
                    className="border-b border-gray-50 hover:bg-gray-50/50 transition"
                  >
                    <td className="p-4">
                      {cert.imageUrl ? (
                        <button
                          type="button"
                          onClick={() => setPreviewImageUrl(cert.imageUrl)}
                          className="relative group w-12 h-12 rounded-lg overflow-hidden border border-gray-200 cursor-pointer block"
                          title="Bấm để xem ảnh lớn"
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
                        <span className="text-xs text-gray-400">Chưa có</span>
                      )}
                    </td>
                    <td className="p-4 font-medium text-emerald-600">
                      {cert.productName}
                    </td>
                    <td className="p-4 text-gray-800 font-medium">
                      <div>{cert.name}</div>
                      {cert.moderationStatus === "REJECTED" && cert.rejectReason && (
                        <p className="text-xs text-rose-600 font-normal mt-1 whitespace-normal max-w-xs">
                          Lý do từ chối: {cert.rejectReason}
                        </p>
                      )}
                    </td>
                    <td className="p-4 text-gray-600">
                      {cert.issuer ? (
                        cert.issuer
                      ) : (
                        <span className="text-amber-600 italic">Chưa cập nhật</span>
                      )}
                    </td>
                    <td className="p-4 text-xs text-gray-600">
                      <div>
                        Cấp:{" "}
                        {cert.issueDate
                          ? new Date(cert.issueDate).toLocaleDateString("vi-VN")
                          : "Chưa cập nhật"}
                      </div>
                      <div className="text-gray-400 mt-0.5">
                        Hạn:{" "}
                        {cert.expiryDate ? (
                          new Date(cert.expiryDate).toLocaleDateString("vi-VN")
                        ) : (
                          <span className="text-amber-600 italic">Chưa cập nhật</span>
                        )}
                      </div>
                    </td>
                    <td className="p-4">
                      {renderStatusBadge(cert.moderationStatus)}
                    </td>
                    <td className="p-4 text-center">
                      <div className="flex items-center justify-center gap-2">
                        <button
                          onClick={() => handleOpenEditModal(cert)}
                          className="p-1.5 text-gray-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition cursor-pointer"
                          title="Sửa chứng nhận"
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() =>
                            handleDeleteCertificate(
                              cert.id,
                              cert.name,
                              cert.productName,
                            )
                          }
                          className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition cursor-pointer"
                          title="Xóa chứng nhận"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ================= MODAL THÊM CHỨNG NHẬN MỚI ================= */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in-95 duration-200">
            <div className="flex justify-between items-center p-5 border-b border-gray-100">
              <h2 className="text-xl font-bold text-gray-800">
                Thêm chứng nhận mới
              </h2>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-gray-400 hover:text-red-500 transition cursor-pointer"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Chọn Sản phẩm <span className="text-red-500">*</span>
                </label>
                <select
                  name="productId"
                  value={formData.productId}
                  onChange={handleChange}
                  className="w-full px-4 py-2.5 text-gray-900 bg-gray-50 border border-gray-200 rounded-xl outline-none"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Tên chứng nhận (VD: VietGAP, OCOP 4 Sao, GlobalGAP){" "}
                  <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  name="name"
                  value={formData.name}
                  onChange={handleChange}
                  className="w-full px-4 py-2.5 text-gray-900 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:border-emerald-500 outline-none transition"
                  placeholder="VD: VietGAP"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Cơ quan cấp <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  name="issuer"
                  value={formData.issuer}
                  onChange={handleChange}
                  className="w-full px-4 py-2.5 text-gray-900 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:border-emerald-500 outline-none transition"
                  placeholder="VD: Chi cục Quản lý Chất lượng Nông Lâm sản"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Ngày cấp <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    name="issueDate"
                    value={formData.issueDate}
                    onChange={handleChange}
                    className="w-full px-4 py-2.5 text-gray-900 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:border-emerald-500 outline-none transition"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Ngày hết hạn <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    name="expiryDate"
                    value={formData.expiryDate}
                    onChange={handleChange}
                    className="w-full px-4 py-2.5 text-gray-900 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:border-emerald-500 outline-none transition"
                  />
                </div>
              </div>

              {/* Tải ảnh chụp/scan giấy chứng nhận thật lên Cloudinary */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                  Ảnh chụp / Scan giấy chứng nhận <span className="text-red-500">*</span>
                </label>
                <label className="flex flex-col items-center justify-center w-full h-36 border-2 border-dashed border-gray-200 rounded-xl bg-gray-50 hover:bg-emerald-50/40 hover:border-emerald-400 cursor-pointer transition overflow-hidden relative">
                  {createImagePreview ? (
                    <img
                      src={createImagePreview}
                      alt="Xem trước giấy chứng nhận"
                      className="w-full h-full object-contain p-1"
                    />
                  ) : (
                    <div className="flex flex-col items-center text-gray-400 text-xs">
                      <UploadCloud className="w-7 h-7 mb-1.5 text-emerald-600" />
                      <span className="font-medium text-gray-600">
                        Bấm để chọn ảnh giấy chứng nhận (JPG, PNG)
                      </span>
                      <span className="text-[11px] mt-0.5">
                        Ảnh rõ số hiệu & dấu mộc giúp Admin duyệt nhanh hơn
                      </span>
                    </div>
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleCreateImageChange}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <div className="p-5 border-t border-gray-100 flex justify-end gap-3 bg-gray-50">
              <button
                onClick={() => setIsModalOpen(false)}
                className="px-5 py-2.5 text-gray-700 font-medium hover:bg-gray-200 rounded-xl transition cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                onClick={handleSubmit}
                disabled={isSubmitting}
                className="px-5 py-2.5 bg-emerald-600 text-white font-medium hover:bg-emerald-700 rounded-xl transition shadow-sm flex items-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                <Award className="w-4 h-4" />
                {isSubmitting ? "Đang gửi duyệt..." : "Gửi kiểm duyệt"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL CẬP NHẬT CHỨNG NHẬN ================= */}
      {isEditModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in-95 duration-200">
            <div className="flex justify-between items-center p-5 border-b border-gray-100">
              <div>
                <h2 className="text-xl font-bold text-gray-800">
                  Cập nhật Chứng nhận
                </h2>
                <p className="text-xs text-emerald-600 font-medium mt-0.5">
                  Sản phẩm: {editingCert?.productName}
                </p>
              </div>
              <button
                onClick={() => {
                  setIsEditModalOpen(false);
                  setEditingCert(null);
                }}
                className="text-gray-400 hover:text-red-500 transition cursor-pointer"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {/* Cảnh báo lý do bị từ chối hoặc nhắc duyệt lại */}
              {editingCert?.moderationStatus === "REJECTED" && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
                  <p className="font-bold">Chứng nhận bị Admin từ chối:</p>
                  <p className="mt-0.5">
                    {editingCert.rejectReason || "Thông tin hoặc ảnh chưa hợp lệ."}
                  </p>
                </div>
              )}

              {editingCert?.moderationStatus === "APPROVED" && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
                  Lưu ý: Chỉnh sửa chứng nhận đã được duyệt sẽ tự động đưa về trạng thái{" "}
                  <strong>Chờ duyệt lại</strong> để đảm bảo tính minh bạch.
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Tên chứng nhận <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  name="name"
                  value={editFormData.name}
                  onChange={handleEditChange}
                  className="w-full px-4 py-2.5 text-gray-900 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:border-emerald-500 outline-none transition"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Cơ quan cấp <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  name="issuer"
                  value={editFormData.issuer}
                  onChange={handleEditChange}
                  placeholder="VD: Chi cục Trồng trọt & BVTV..."
                  className="w-full px-4 py-2.5 text-gray-900 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:border-emerald-500 outline-none transition"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Ngày cấp <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    name="issueDate"
                    value={editFormData.issueDate}
                    onChange={handleEditChange}
                    className="w-full px-4 py-2.5 text-gray-900 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:border-emerald-500 outline-none transition"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Ngày hết hạn <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    name="expiryDate"
                    value={editFormData.expiryDate}
                    onChange={handleEditChange}
                    className="w-full px-4 py-2.5 text-gray-900 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:border-emerald-500 outline-none transition"
                  />
                </div>
              </div>

              {/* Đổi ảnh giấy chứng nhận */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                  Ảnh giấy chứng nhận (bấm để thay ảnh mới)
                </label>
                <label className="flex flex-col items-center justify-center w-full h-36 border-2 border-dashed border-gray-200 rounded-xl bg-gray-50 hover:bg-emerald-50/40 hover:border-emerald-400 cursor-pointer transition overflow-hidden">
                  {editImagePreview ? (
                    <img
                      src={editImagePreview}
                      alt="Ảnh chứng nhận"
                      className="w-full h-full object-contain p-1"
                    />
                  ) : (
                    <div className="flex flex-col items-center text-gray-400 text-xs">
                      <UploadCloud className="w-6 h-6 mb-1 text-emerald-600" />
                      <span>Tải ảnh giấy chứng nhận mới</span>
                    </div>
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleEditImageChange}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <div className="p-5 border-t border-gray-100 flex justify-end gap-3 bg-gray-50">
              <button
                onClick={() => {
                  setIsEditModalOpen(false);
                  setEditingCert(null);
                }}
                className="px-5 py-2.5 text-gray-700 font-medium hover:bg-gray-200 rounded-xl transition cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                onClick={handleUpdateCertificate}
                disabled={isSubmitting}
                className="px-5 py-2.5 bg-emerald-600 text-white font-medium hover:bg-emerald-700 rounded-xl transition shadow-sm disabled:opacity-50 cursor-pointer"
              >
                {isSubmitting ? "Đang lưu..." : "Lưu & Gửi duyệt lại"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lightbox xem ảnh giấy chứng nhận phóng to */}
      {previewImageUrl && (
        <div
          onClick={() => setPreviewImageUrl(null)}
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 cursor-zoom-out"
        >
          <img
            src={previewImageUrl}
            alt="Ảnh giấy chứng nhận"
            className="max-w-3xl max-h-[85vh] rounded-xl shadow-2xl object-contain bg-white"
          />
        </div>
      )}
    </div>
  );
}
