"use client";
import React, { useState, useEffect } from "react";
import {
  Eye,
  X,
  MapPin,
  Phone,
  User,
  Package,
  CheckCircle,
  Truck,
  XCircle,
} from "lucide-react";
import { orderService } from "@/services/order.service";
import { formatOrderCode, formatBatchCode } from "@/utils/order";
import { toast } from "sonner";

// Danh sách lý do hủy đơn chuẩn hóa dành cho Người bán (gửi về BE để hiển thị minh bạch cho Người mua & Admin)
const SELLER_CANCEL_REASONS = [
  "Sản phẩm tạm hết hàng / không đủ số lượng giao",
  "Nông sản không đạt chất lượng giao hàng",
  "Không liên hệ được khách hàng để xác nhận đơn",
  "Khách hàng yêu cầu hủy đơn",
];

export default function SellerOrdersPage() {
  const [orders, setOrders] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedOrder, setSelectedOrder] = useState<any>(null);
  const [isUpdating, setIsUpdating] = useState(false);
  const [showCancelForm, setShowCancelForm] = useState(false);
  const [cancelReason, setCancelReason] = useState(SELLER_CANCEL_REASONS[0]);

  // 1. Hàm tải danh sách đơn hàng từ Backend
  const fetchOrders = async () => {
    try {
      setIsLoading(true);
      const data = await orderService.getStoreOrders();
      setOrders(data);
    } catch (error) {
      console.error("Lỗi lấy đơn hàng:", error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, []);

  // 2. Hàm Cập nhật trạng thái đơn (Khi người bán bấm Duyệt / Giao / Hủy kèm lý do)
  const handleUpdateStatus = async (
    orderId: string,
    newStatus: string,
    reason?: string,
  ) => {
    try {
      setIsUpdating(true);
      const updated = await orderService.updateOrderStatus(
        orderId,
        newStatus,
        reason,
      );
      if (newStatus === "SHIPPING" && updated?.trackingCode) {
        toast.success(
          `Đã bàn giao vận chuyển GHN! Mã vận đơn: ${updated.trackingCode}`,
          { duration: 6000 },
        );
      } else if (newStatus === "CANCELLED") {
        toast.success("Đã hủy đơn hàng và hoàn lại số lượng vào kho!");
      } else {
        toast.success("Cập nhật trạng thái thành công!");
      }
      setSelectedOrder(null); // Đóng popup
      setShowCancelForm(false);
      setCancelReason(SELLER_CANCEL_REASONS[0]);
      fetchOrders(); // Tải lại danh sách đơn hàng cho mới
    } catch (error: any) {
      toast.error("Lỗi: " + error.message);
    } finally {
      setIsUpdating(false);
    }
  };

  // Mở / đóng popup chi tiết và đặt lại trạng thái form hủy đơn
  const handleOpenOrderDetail = (order: any) => {
    setSelectedOrder(order);
    setShowCancelForm(false);
    setCancelReason(SELLER_CANCEL_REASONS[0]);
  };

  const handleCloseOrderDetail = () => {
    setSelectedOrder(null);
    setShowCancelForm(false);
    setCancelReason(SELLER_CANCEL_REASONS[0]);
  };

  // 3. Hàm dịch Trạng thái từ Database (Tiếng Anh) sang Tiếng Việt có màu
  const getStatusDisplay = (status: string) => {
    switch (status) {
      case "PENDING":
        return { text: "Chờ xác nhận", color: "bg-amber-100 text-amber-700" };
      case "PACKING":
        return { text: "Đang đóng gói", color: "bg-indigo-100 text-indigo-700" };
      case "SHIPPING":
        return { text: "Đang giao hàng", color: "bg-blue-100 text-blue-700" };
      case "COMPLETED":
        return { text: "Hoàn thành", color: "bg-emerald-100 text-emerald-700" };
      case "CANCELLED":
        return { text: "Đã hủy", color: "bg-rose-100 text-rose-700" };
      default:
        return { text: status, color: "bg-gray-100 text-gray-700" };
    }
  };

  return (
    <div className="space-y-6">
      {/* Tiêu đề trang */}
      <div>
        <h1 className="text-2xl font-bold text-gray-800">Quản lý Đơn hàng</h1>
        <p className="text-sm text-gray-500">
          Theo dõi và cập nhật trạng thái đơn hàng từ người mua
        </p>
      </div>

      {/* Bảng danh sách đơn hàng */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left whitespace-nowrap">
            <thead className="bg-gray-50 border-b border-gray-100 text-xs font-semibold text-gray-500 uppercase tracking-wider">
              <tr>
                <th className="p-4">Mã đơn</th>
                <th className="p-4">Ngày đặt</th>
                <th className="p-4">Khách hàng</th>
                <th className="p-4">Tổng tiền thanh toán</th>
                <th className="p-4">Trạng thái</th>
                <th className="p-4 text-center">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50 text-sm">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-gray-400">
                    Đang tải danh sách đơn hàng...
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-gray-400">
                    Chưa có đơn hàng nào
                  </td>
                </tr>
              ) : (
                orders.map((order) => {
                  const statusObj = getStatusDisplay(order.status);
                  const itemsSubtotal = (
                    order.items?.reduce(
                      (sum: number, item: any) =>
                        sum + item.quantity * item.priceAtPurchase,
                      0,
                    ) || 0
                  );
                  const displayTotal = order.totalAmount || (itemsSubtotal + Number(order.shippingFee || 0));

                  return (
                    <tr
                      key={order.id}
                      className="hover:bg-emerald-50/30 transition"
                    >
                      <td className="p-4 font-mono font-bold text-gray-700">
                        <div className="flex flex-col gap-1 items-start">
                          <span>
                            {formatOrderCode(order.id, order.createdAt)}
                          </span>
                          {/* Huy hiệu cảnh báo Admin nhắc nhở khẩn cấp */}
                          {order.adminRemind &&
                            (order.status === "PENDING" ||
                              order.status === "PACKING") && (
                              <span
                                className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-200 animate-pulse"
                                title={order.adminRemind}
                              >
                                📢 Admin nhắc xử lý gấp
                              </span>
                            )}
                        </div>
                      </td>
                      <td className="p-4 text-gray-500">
                        {new Date(order.createdAt).toLocaleString("vi-VN")}
                      </td>
                      <td className="p-4 text-gray-800 font-medium">
                        {order.receiverName || order.user?.fullName || "Khách Ẩn danh"}
                      </td>

                      {/* ĐÃ CẬP NHẬT: Hiển thị Tổng tiền khách thanh toán (180k) kèm ghi chú tiền ship */}
                      <td className="p-4">
                        <div className="font-bold text-emerald-600 text-base">
                          {Number(displayTotal).toLocaleString("vi-VN")}đ
                        </div>
                        {Number(order.shippingFee) > 0 && (
                          <div className="text-[11px] text-gray-400 font-normal">
                            (Gồm {Number(order.shippingFee).toLocaleString("vi-VN")}đ ship)
                          </div>
                        )}
                      </td>

                      <td className="p-4">
                        <span
                          className={`px-3 py-1 rounded-full text-xs font-medium ${statusObj.color}`}
                        >
                          {statusObj.text}
                        </span>
                      </td>
                      <td className="p-4 flex items-center justify-center">
                        <button
                          onClick={() => handleOpenOrderDetail(order)}
                          className="text-gray-500 hover:bg-emerald-50 hover:text-emerald-600 px-3 py-1.5 rounded-lg flex items-center gap-2 text-sm font-medium transition cursor-pointer"
                        >
                          <Eye className="w-4 h-4" /> Chi tiết
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Popup Xem chi tiết & Duyệt đơn hàng */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden animate-in fade-in duration-200">
            {/* Header Modal */}
            <div className="flex justify-between items-center p-5 border-b border-gray-100 bg-gray-50/50">
              <div>
                <h2 className="text-lg font-bold text-gray-800">
                  Chi tiết Đơn hàng
                </h2>
                <p className="text-xs text-gray-500 font-mono">
                  {formatOrderCode(selectedOrder.id, selectedOrder.createdAt)}
                </p>
              </div>
              <button
                onClick={handleCloseOrderDetail}
                className="text-gray-400 hover:text-gray-600 p-1 rounded-lg hover:bg-gray-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Nội dung Modal */}
            <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
              {/* Thông tin Người nhận hàng */}
              <div className="bg-gray-50 p-4 rounded-xl border border-gray-100 space-y-2">
                <h3 className="font-semibold text-gray-800 flex items-center gap-2 mb-2">
                  <User className="w-4 h-4 text-emerald-600" /> Thông tin người
                  nhận
                </h3>
                <p className="text-sm text-gray-700 flex items-center gap-2">
                  <User className="w-4 h-4 text-gray-400" />{" "}
                  {selectedOrder.receiverName || selectedOrder.user?.fullName}
                </p>
                <p className="text-sm text-gray-700 flex items-center gap-2">
                  <Phone className="w-4 h-4 text-gray-400" />{" "}
                  {selectedOrder.phone ||
                    selectedOrder.user?.phone ||
                    "Chưa cung cấp"}
                </p>
                <p className="text-sm text-gray-700 flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-gray-400" />{" "}
                  {selectedOrder.shippingAddress}
                </p>
                {selectedOrder.trackingCode && (
                  <p className="text-sm text-emerald-700 flex items-center gap-2 pt-1 font-medium">
                    <Truck className="w-4 h-4 text-emerald-600" />
                    Mã vận đơn GHN:{" "}
                    <span className="font-mono font-bold bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                      {selectedOrder.trackingCode}
                    </span>
                  </p>
                )}
              </div>

              {/* Thông báo Nhắc nhở khẩn cấp từ Quản trị viên */}
              {selectedOrder.adminRemind &&
                (selectedOrder.status === "PENDING" ||
                  selectedOrder.status === "PACKING") && (
                  <div className="p-4 bg-blue-50 border border-blue-200 rounded-xl space-y-1">
                    <p className="text-xs font-bold text-blue-800 uppercase tracking-wider">
                      📢 Nhắc nhở khẩn cấp từ Quản trị viên
                    </p>
                    <p className="text-sm text-blue-700 font-medium">
                      {selectedOrder.adminRemind}
                    </p>
                  </div>
                )}

              {/* Thông báo Lý do hủy đơn nếu bị hủy */}
              {selectedOrder.status === "CANCELLED" && (
                <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl space-y-1">
                  <p className="text-xs font-bold text-rose-800 uppercase tracking-wider">
                    Đơn hàng đã bị hủy{" "}
                    {selectedOrder.cancelledBy === "ADMIN"
                      ? "(Trọng tài Quản trị viên can thiệp)"
                      : selectedOrder.cancelledBy === "SELLER"
                        ? "(Do gian hàng chủ động hủy)"
                        : "(Do khách mua hủy)"}
                  </p>
                  <p className="text-sm text-rose-700 font-medium">
                    Lý do:{" "}
                    {selectedOrder.cancelReason || "Không có lý do chi tiết"}
                  </p>
                </div>
              )}

              {/* Danh sách Món hàng */}
              <div>
                <h3 className="font-semibold text-gray-800 flex items-center gap-2 mb-3">
                  <Package className="w-4 h-4 text-emerald-600" /> Danh sách sản
                  phẩm
                </h3>
                <div className="space-y-3">
                  {selectedOrder.items?.map((item: any, index: number) => (
                    <div
                      key={index}
                      className="flex justify-between items-center p-3 border border-gray-100 rounded-lg"
                    >
                      <div>
                        <p className="font-medium text-gray-800">
                          {item.product?.name || "Sản phẩm"}
                        </p>
                        {item.batch && (
                          <p className="text-xs text-gray-500 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className="font-mono font-semibold text-emerald-700 bg-emerald-50 border border-emerald-100 px-1.5 py-0.5 rounded">
                              {formatBatchCode(item.product?.name, item.batch.harvestDate, item.batch.id)}
                            </span>
                            {item.batch.harvestDate && (
                              <span>
                                Thu hoạch: {new Date(item.batch.harvestDate).toLocaleDateString("vi-VN")}
                              </span>
                            )}
                            {item.batch.expiryDate && (
                              <span>
                                • HSD: {new Date(item.batch.expiryDate).toLocaleDateString("vi-VN")}
                              </span>
                            )}
                          </p>
                        )}
                        <p className="text-sm text-gray-500 mt-0.5">
                          Số lượng: {item.quantity}
                        </p>
                      </div>
                      <p className="font-medium text-gray-800">
                        {(item.quantity * item.priceAtPurchase).toLocaleString(
                          "vi-VN",
                        )}
                        đ
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* ĐÃ CẬP NHẬT: Bảng bóc tách tài chính 4 dòng minh bạch (Chuẩn Shopee) */}
              <div className="pt-4 border-t border-gray-100 space-y-2.5 text-sm bg-gray-50 p-4 rounded-xl border">
                {/* 1. Tiền hàng nông sản */}
                <div className="flex justify-between items-center text-gray-600">
                  <span>Tiền hàng nông sản:</span>
                  <span className="font-semibold text-gray-800">
                    {(
                      selectedOrder.items?.reduce(
                        (sum: number, item: any) =>
                          sum + item.quantity * item.priceAtPurchase,
                        0,
                      ) || 0
                    ).toLocaleString("vi-VN")}
                    đ
                  </span>
                </div>

                {/* 2. Tiền vận chuyển */}
                <div className="flex justify-between items-center text-gray-600">
                  <span>Phí vận chuyển (Khách trả):</span>
                  <span className="font-semibold text-gray-800">
                    {Number(selectedOrder.shippingFee || 0).toLocaleString("vi-VN")}đ
                  </span>
                </div>

                {/* 3. Tổng thanh toán */}
                <div className="flex justify-between items-center pt-2 border-t border-gray-200">
                  <span className="font-bold text-gray-900">Tổng khách thanh toán:</span>
                  <span className="font-extrabold text-blue-600 text-lg">
                    {Number(
                      selectedOrder.totalAmount ||
                        (selectedOrder.items?.reduce(
                          (sum: number, item: any) =>
                            sum + item.quantity * item.priceAtPurchase,
                          0,
                        ) || 0) + Number(selectedOrder.shippingFee || 0)
                    ).toLocaleString("vi-VN")}
                    đ
                  </span>
                </div>

                {/* 4. Phí chiết khấu sàn 5% & Thực nhận của Shop (95%) — đồng bộ với Tổng quan & Xuất Word */}
                {(() => {
                  const productSubtotal =
                    selectedOrder.items?.reduce(
                      (sum: number, item: any) =>
                        sum + item.quantity * item.priceAtPurchase,
                      0,
                    ) || 0;
                  const platformFee = Math.round(productSubtotal * 0.05);
                  const shopNetAmount = productSubtotal - platformFee;
                  return (
                    <>
                      <div className="flex justify-between items-center text-xs text-purple-700 pt-1">
                        <span>Phí chiết khấu sàn AgriMarket (5% tiền hàng):</span>
                        <span className="font-semibold">
                          -{platformFee.toLocaleString("vi-VN")}đ
                        </span>
                      </div>
                      <div className="flex justify-between items-center pt-2 text-xs bg-emerald-50 text-emerald-800 p-2.5 rounded-lg border border-emerald-100">
                        <span className="font-medium">
                          👉 Thực nhận của Shop (95% tiền hàng):
                        </span>
                        <span className="font-bold text-sm text-emerald-700">
                          {shopNetAmount.toLocaleString("vi-VN")}đ
                        </span>
                      </div>
                    </>
                  );
                })()}
              </div>
            </div>

            {/* Footer Modal: Các nút thao tác theo từng trạng thái đơn hàng */}
            <div className="p-5 border-t border-gray-100 flex flex-wrap justify-end gap-3 bg-gray-50">
              {/* 1. Trạng thái PENDING (Chờ xác nhận) */}
              {selectedOrder.status === "PENDING" && !showCancelForm && (
                <>
                  <button
                    onClick={() => setShowCancelForm(true)}
                    disabled={isUpdating}
                    className="px-5 py-2.5 flex items-center gap-2 bg-red-100 text-red-700 font-medium hover:bg-red-200 rounded-xl transition disabled:opacity-50 cursor-pointer"
                  >
                    <XCircle className="w-5 h-5" /> Hủy đơn
                  </button>
                  <button
                    onClick={() =>
                      handleUpdateStatus(selectedOrder.id, "PACKING")
                    }
                    disabled={isUpdating}
                    className="px-5 py-2.5 flex items-center gap-2 bg-amber-600 text-white font-medium hover:bg-amber-700 rounded-xl transition shadow-sm disabled:opacity-50 cursor-pointer"
                  >
                    <Package className="w-5 h-5" /> Xác nhận & Đóng gói
                  </button>
                </>
              )}

              {/* Form chọn lý do hủy đơn cho Người bán trước khi xác nhận hủy */}
              {selectedOrder.status === "PENDING" && showCancelForm && (
                <div className="w-full bg-rose-50/80 border border-rose-200 rounded-xl p-4 space-y-3">
                  <div className="space-y-1">
                    <p className="text-xs font-bold text-rose-800 uppercase tracking-wider">
                      Chọn lý do hủy đơn hàng
                    </p>
                    <p className="text-xs text-rose-700">
                      Lý do này sẽ được hiển thị tới người mua và hệ thống sẽ tự động hoàn tồn kho về lô hàng.
                    </p>
                  </div>
                  <select
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-rose-300 rounded-xl outline-none text-gray-800 font-medium"
                  >
                    {SELLER_CANCEL_REASONS.map((reason) => (
                      <option key={reason} value={reason}>
                        {reason}
                      </option>
                    ))}
                  </select>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowCancelForm(false)}
                      disabled={isUpdating}
                      className="px-4 py-2 text-sm font-medium text-gray-600 bg-white border border-gray-200 hover:bg-gray-100 rounded-xl transition cursor-pointer"
                    >
                      Quay lại
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateStatus(
                          selectedOrder.id,
                          "CANCELLED",
                          cancelReason,
                        )
                      }
                      disabled={isUpdating}
                      className="px-4 py-2 text-sm font-semibold flex items-center gap-1.5 bg-rose-600 text-white hover:bg-rose-700 rounded-xl transition shadow-sm disabled:opacity-50 cursor-pointer"
                    >
                      <XCircle className="w-4 h-4" />
                      {isUpdating ? "Đang hủy..." : "Xác nhận hủy đơn"}
                    </button>
                  </div>
                </div>
              )}

              {/* 2. Trạng thái PACKING (Đang đóng gói) */}
              {selectedOrder.status === "PACKING" && (
                <button
                  onClick={() =>
                    handleUpdateStatus(selectedOrder.id, "SHIPPING")
                  }
                  disabled={isUpdating}
                  className="px-5 py-2.5 flex items-center gap-2 bg-emerald-600 text-white font-medium hover:bg-emerald-700 rounded-xl transition shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  <Truck className="w-5 h-5" /> Giao hàng ngay
                </button>
              )}

              {/* 3. Trạng thái SHIPPING (Đang giao hàng) */}
              {selectedOrder.status === "SHIPPING" && (
                <button
                  onClick={() =>
                    handleUpdateStatus(selectedOrder.id, "COMPLETED")
                  }
                  disabled={isUpdating}
                  className="px-5 py-2.5 flex items-center gap-2 bg-blue-600 text-white font-medium hover:bg-blue-700 rounded-xl transition shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  <CheckCircle className="w-5 h-5" /> Xác nhận Khách đã nhận
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}