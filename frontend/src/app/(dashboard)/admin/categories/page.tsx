"use client";
import React, { useState, useEffect } from "react";
import {
  Tags,
  Plus,
  Search,
  Edit,
  Trash2,
  X,
  Package,
  Calendar,
  Layers,
  UploadCloud,
} from "lucide-react";
import { categoryService } from "@/services/category.service";
import { toast } from "sonner";

export default function AdminCategoriesPage() {
  const [categories, setCategories] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");

  // State Modal (Thêm / Sửa kèm Upload ảnh đại diện danh mục)
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<any | null>(null);
  const [categoryName, setCategoryName] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // 1. Tải danh sách danh mục
  const fetchCategories = async () => {
    try {
      setIsLoading(true);
      const data = await categoryService.getAllCategories();
      setCategories(data);
    } catch (error: any) {
      console.error("Lỗi tải danh mục:", error);
      toast.error("Lỗi tải danh mục: " + error.message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchCategories();
  }, []);

  // 2. Thống kê nhanh
  const totalCategories = categories.length;
  const totalProductsClassified = categories.reduce((sum, c) => sum + (c.count || 0), 0);

  // 3. Lọc danh mục theo tên
  const filteredCategories = categories.filter((cat) =>
    (cat.name || "").toLowerCase().includes(searchTerm.toLowerCase()),
  );

  // 4. Mở modal thêm mới
  const handleOpenAddModal = () => {
    setEditingCategory(null);
    setCategoryName("");
    setImageFile(null);
    setImagePreview("");
    setIsModalOpen(true);
  };

  // 5. Mở modal chỉnh sửa
  const handleOpenEditModal = (cat: any) => {
    setEditingCategory(cat);
    setCategoryName(cat.name || "");
    setImageFile(null);
    setImagePreview(cat.imageUrl || "");
    setIsModalOpen(true);
  };

  // Xử lý chọn file ảnh đại diện danh mục
  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setImageFile(file);
      setImagePreview(URL.createObjectURL(file));
    }
  };

  // 6. Xử lý lưu (Thêm mới hoặc Cập nhật qua FormData)
  const handleSubmit = async () => {
    if (!categoryName.trim()) {
      return toast.error("Vui lòng nhập tên danh mục!");
    }

    // Khi tạo danh mục mới: yêu cầu tải ảnh đại diện để Trang chủ hiển thị đúng hình ảnh
    if (!editingCategory && !imageFile) {
      return toast.error("Vui lòng tải lên ảnh đại diện cho danh mục mới!");
    }

    try {
      setIsSubmitting(true);
      const payload = new FormData();
      payload.append("name", categoryName.trim());
      if (imageFile) {
        payload.append("image", imageFile);
      }

      if (editingCategory) {
        await categoryService.updateCategory(editingCategory.id, payload);
        toast.success("Cập nhật danh mục thành công!");
      } else {
        await categoryService.createCategory(payload);
        toast.success("Thêm danh mục mới thành công!");
      }
      setIsModalOpen(false);
      setEditingCategory(null);
      setCategoryName("");
      setImageFile(null);
      setImagePreview("");
      fetchCategories();
    } catch (error: any) {
      toast.error("Lỗi: " + error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  // 7. Xóa danh mục
  const handleDeleteCategory = async (cat: any) => {
    if (
      !confirm(
        `Bạn có chắc chắn muốn xóa danh mục "${cat.name}" không?`
      )
    ) {
      return;
    }

    try {
      await categoryService.deleteCategory(cat.id);
      toast.success("Xóa danh mục thành công!");
      fetchCategories();
    } catch (error: any) {
      toast.error("Lỗi xóa danh mục: " + error.message);
    }
  };

  if (isLoading) {
    return (
      <div className="p-8 flex flex-col items-center justify-center min-h-[400px] text-gray-500">
        <div className="w-8 h-8 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin mb-3"></div>
        <p className="text-sm font-medium">Đang tải danh mục nông sản...</p>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* TIÊU ĐỀ & NÚT THÊM */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Tags className="w-6 h-6 text-emerald-600" />
            <h1 className="text-2xl font-bold text-gray-800">
              Danh mục Nông sản Hệ thống
            </h1>
          </div>
          <p className="text-gray-500 text-sm mt-0.5">
            Cấu hình danh mục mặt hàng cho toàn bộ người bán và khách mua trên sàn
          </p>
        </div>
        <button
          onClick={handleOpenAddModal}
          className="flex items-center gap-2 bg-emerald-600 text-white px-4 py-2.5 rounded-xl hover:bg-emerald-700 transition font-medium shadow-sm self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Thêm danh mục mới
        </button>
      </div>

      {/* THẺ THỐNG KÊ NHANH */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">
              Tổng số danh mục
            </p>
            <p className="text-2xl font-bold text-gray-900 mt-1">{totalCategories}</p>
            <p className="text-xs text-gray-400 mt-0.5">Phân loại đang hoạt động</p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <Layers className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">
              Tổng sản phẩm đã phân loại
            </p>
            <p className="text-2xl font-bold text-blue-600 mt-1">{totalProductsClassified}</p>
            <p className="text-xs text-gray-400 mt-0.5">Nông sản niêm yết trên toàn sàn</p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
            <Package className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* THANH TÌM KIẾM */}
      <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-100">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm theo tên danh mục..."
            className="w-full pl-10 pr-4 py-2 text-sm bg-gray-50 border border-gray-200 rounded-xl outline-none focus:bg-white focus:border-emerald-500 transition"
          />
        </div>
      </div>

      {/* BẢNG DANH MỤC */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left whitespace-nowrap">
            <thead className="bg-gray-50 border-b border-gray-100 text-xs font-semibold text-gray-500 uppercase tracking-wider">
              <tr>
                <th className="p-4">Ảnh đại diện</th>
                <th className="p-4">Tên danh mục</th>
                <th className="p-4 text-center">Số lượng sản phẩm</th>
                <th className="p-4">Ngày tạo</th>
                <th className="p-4 text-center">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50 text-sm">
              {filteredCategories.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-gray-400">
                    Không tìm thấy danh mục nào phù hợp.
                  </td>
                </tr>
              ) : (
                filteredCategories.map((cat) => (
                  <tr key={cat.id} className="hover:bg-gray-50/50 transition">
                    {/* Ảnh đại diện danh mục */}
                    <td className="p-4">
                      {cat.imageUrl ? (
                        <img
                          src={cat.imageUrl}
                          alt={cat.name}
                          className="w-11 h-11 rounded-full object-cover border border-gray-200 bg-white"
                        />
                      ) : (
                        <div
                          className="w-11 h-11 rounded-full bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center"
                          title="Đang dùng ảnh mặc định theo từ khóa (bấm Sửa để tải ảnh riêng)"
                        >
                          <Tags className="w-4 h-4" />
                        </div>
                      )}
                    </td>

                    {/* Tên danh mục */}
                    <td className="p-4">
                      <p className="font-bold text-gray-900">{cat.name}</p>
                      {!cat.imageUrl && (
                        <span className="text-[11px] text-gray-400">
                          Ảnh tự động (chưa tải ảnh riêng)
                        </span>
                      )}
                    </td>

                    {/* Số lượng sản phẩm */}
                    <td className="p-4 text-center">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-100">
                        <Package className="w-3.5 h-3.5" />
                        {cat.count} sản phẩm
                      </span>
                    </td>

                    {/* Ngày tạo */}
                    <td className="p-4 text-xs text-gray-500">
                      <div className="flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-gray-400" />
                        <span>
                          {cat.createdAt
                            ? new Date(cat.createdAt).toLocaleDateString("vi-VN")
                            : "N/A"}
                        </span>
                      </div>
                    </td>

                    {/* Thao tác */}
                    <td className="p-4 text-center">
                      <div className="flex items-center justify-center gap-2">
                        <button
                          onClick={() => handleOpenEditModal(cat)}
                          className="p-1.5 text-gray-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition"
                          title="Sửa danh mục"
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteCategory(cat)}
                          className="p-1.5 text-gray-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                          title="Xóa danh mục"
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

      {/* ================= MODAL THÊM / SỬA DANH MỤC ================= */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="flex justify-between items-center p-5 border-b border-gray-100">
              <h2 className="text-lg font-bold text-gray-800">
                {editingCategory ? "Cập nhật Danh mục" : "Thêm Danh mục Mới"}
              </h2>
              <button
                onClick={() => {
                  setIsModalOpen(false);
                  setEditingCategory(null);
                }}
                className="text-gray-400 hover:text-rose-500 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Tên danh mục <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={categoryName}
                  onChange={(e) => setCategoryName(e.target.value)}
                  placeholder="VD: Rau củ quả hữu cơ, Mật ong rừng, Trà & Cà phê..."
                  className="w-full px-4 py-2.5 text-sm bg-gray-50 border border-gray-200 rounded-xl outline-none focus:bg-white focus:border-emerald-500 transition"
                />
              </div>

              {/* Tải ảnh đại diện danh mục lên Cloudinary */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                  Ảnh đại diện danh mục{" "}
                  {!editingCategory && <span className="text-red-500">*</span>}
                </label>
                <label className="flex flex-col items-center justify-center w-full h-36 border-2 border-dashed border-gray-200 rounded-xl bg-gray-50 hover:bg-emerald-50/40 hover:border-emerald-400 cursor-pointer transition overflow-hidden">
                  {imagePreview ? (
                    <div className="flex flex-col items-center gap-1.5 py-2">
                      <img
                        src={imagePreview}
                        alt="Xem trước ảnh danh mục"
                        className="w-24 h-24 rounded-full object-cover border border-gray-200 bg-white shadow-xs"
                      />
                      <span className="text-[11px] text-emerald-600 font-medium">
                        Bấm để đổi ảnh khác
                      </span>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center text-gray-400 text-xs px-4 text-center">
                      <UploadCloud className="w-7 h-7 mb-1.5 text-emerald-600" />
                      <span className="font-medium text-gray-600">
                        Bấm để chọn ảnh đại diện (JPG, PNG, WEBP)
                      </span>
                      <span className="text-[11px] mt-0.5">
                        {editingCategory
                          ? "Bỏ trống nếu muốn giữ ảnh hiện tại"
                          : "Hiển thị trực tiếp trên mục Danh mục ở Trang chủ"}
                      </span>
                    </div>
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImageChange}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <div className="p-4 border-t border-gray-100 flex justify-end gap-2.5 bg-gray-50">
              <button
                onClick={() => {
                  setIsModalOpen(false);
                  setEditingCategory(null);
                }}
                className="px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-200 rounded-xl transition"
              >
                Hủy bỏ
              </button>
              <button
                onClick={handleSubmit}
                disabled={isSubmitting}
                className="px-4 py-2 text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 rounded-xl transition shadow-sm disabled:opacity-50"
              >
                {isSubmitting ? "Đang lưu..." : editingCategory ? "Lưu thay đổi" : "Tạo danh mục"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}