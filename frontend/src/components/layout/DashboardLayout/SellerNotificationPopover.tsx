"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bell,
  Package,
  Clock,
  Truck,
  CheckCircle2,
  XCircle,
  ChevronRight,
  Store,
  Award,
} from "lucide-react";
import { orderService } from "@/services/order.service";
import { storeService } from "@/services/store.service";
import { productService } from "@/services/product.service";
import { certificateService } from "@/services/certificate.service";
import { useAuthStore } from "@/store/auth.store";
import { formatOrderCode } from "@/utils/order";

// Hàm phân loại nội dung thông báo theo vai trò và trạng thái đơn
const getNotificationInfo = (order: any, isAdmin: boolean) => {
  const orderCode = formatOrderCode(order.id, order.createdAt);
  const customerName = order.receiverName || order.user?.fullName || "Khách hàng";
  const storeName = order.items?.[0]?.product?.store?.name || order.store?.name || "Gian hàng";
  const orderAgeMs = Date.now() - new Date(order.createdAt).getTime();
  const isPendingDelayed = order.status === "PENDING" && orderAgeMs > 24 * 60 * 60 * 1000;
  const isPackingDelayed = order.status === "PACKING" && orderAgeMs > 48 * 60 * 60 * 1000;

  // Ưu tiên hiển thị lời nhắc thủ công từ Quản trị viên nếu đơn vẫn đang chờ xử lý / đóng gói
  if (
    order.adminRemind &&
    (order.status === "PENDING" || order.status === "PACKING")
  ) {
    return {
      title: `📢 [Admin nhắc gấp] ${orderCode}`,
      desc: isAdmin
        ? `Đã nhắc Shop ${storeName}: "${order.adminRemind}"`
        : order.adminRemind,
      icon: Bell,
      iconColor: "text-blue-600",
      iconBg: "bg-blue-50",
    };
  }

  switch (order.status) {
    case "PENDING":
      if (isPendingDelayed) {
        return {
          title: `⏰ Chậm xác nhận ${orderCode}`,
          desc: isAdmin
            ? `Shop ${storeName} chưa xác nhận đơn của ${customerName} quá 24h.`
            : `Đơn của ${customerName} đã chờ xác nhận quá 24h. Vui lòng xử lý ngay!`,
          icon: Clock,
          iconColor: "text-rose-500",
          iconBg: "bg-rose-50",
        };
      }
      return {
        title: `Đơn hàng mới ${orderCode}`,
        desc: isAdmin 
          ? `${customerName} vừa đặt đơn COD tại ${storeName}.`
          : `${customerName} vừa đặt đơn COD. Vui lòng xác nhận & đóng gói.`,
        icon: Clock,
        iconColor: "text-amber-500",
        iconBg: "bg-amber-50",
      };
    case "PACKING":
      if (isPackingDelayed) {
        return {
          title: `⚠️ Chậm gửi hàng (>48h) ${orderCode}`,
          desc: isAdmin
            ? `Shop ${storeName} đóng gói quá 48h chưa gửi hàng cho ${customerName}.`
            : `Đơn của ${customerName} đóng gói quá 48h chưa gửi. Vui lòng bàn giao gấp!`,
          icon: Package,
          iconColor: "text-amber-600",
          iconBg: "bg-amber-50",
        };
      }
      return {
        title: `Đơn đã thanh toán ${orderCode}`,
        desc: isAdmin
          ? `${customerName} đã thanh toán VNPay tại ${storeName}.`
          : `${customerName} đã thanh toán VNPay. Vui lòng đóng gói và giao hàng.`,
        icon: Package,
        iconColor: "text-blue-500",
        iconBg: "bg-blue-50",
      };
    case "SHIPPING":
      return {
        title: `Đơn đang giao ${orderCode}`,
        desc: `Đơn ${orderCode} đang trên đường giao tới ${customerName}.`,
        icon: Truck,
        iconColor: "text-indigo-500",
        iconBg: "bg-indigo-50",
      };
    case "COMPLETED":
      return {
        title: `Đơn hoàn tất ${orderCode}`,
        desc: `Đã giao hàng thành công cho ${customerName}.`,
        icon: CheckCircle2,
        iconColor: "text-emerald-500",
        iconBg: "bg-emerald-50",
      };
    case "CANCELLED":
      return {
        title: `Đơn đã hủy ${orderCode}`,
        desc: order.cancelReason
          ? `${order.cancelledBy === "ADMIN" ? "[Admin] " : order.cancelledBy === "BUYER" ? "[Khách] " : ""}${order.cancelReason}`
          : `Đơn hàng ${orderCode} đã bị hủy.`,
        icon: XCircle,
        iconColor: "text-rose-500",
        iconBg: "bg-rose-50",
      };
    default:
      return {
        title: `Đơn hàng ${orderCode}`,
        desc: "Có cập nhật mới về đơn hàng.",
        icon: Package,
        iconColor: "text-gray-500",
        iconBg: "bg-gray-50",
      };
  }
};

export const SellerNotificationPopover = () => {
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const isAdmin = user?.role === "ADMIN";
  const ordersUrl = isAdmin ? "/admin/orders" : "/seller/orders";

  const [isOpen, setIsOpen] = useState(false);
  const [orders, setOrders] = useState<any[]>([]);
  const [pendingStores, setPendingStores] = useState<any[]>([]);
  const [pendingProducts, setPendingProducts] = useState<any[]>([]);
  const [pendingCerts, setPendingCerts] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Đóng popover khi click ra ngoài
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen]);

  // Tải danh sách đơn hàng (và gian hàng + sản phẩm + chứng nhận chờ duyệt nếu là Admin)
  const fetchOrders = async () => {
    try {
      setIsLoading(true);
      const [ordersData, storesData, productsData, certsData] = await Promise.all([
        orderService.getStoreOrders().catch(() => []),
        isAdmin ? storeService.getAllStoresForAdmin().catch(() => []) : Promise.resolve([]),
        isAdmin
          ? productService.getProducts({ includeUnapproved: true }).catch(() => [])
          : Promise.resolve([]),
        isAdmin ? certificateService.getAllForAdmin().catch(() => []) : Promise.resolve([]),
      ]);
      setOrders(Array.isArray(ordersData) ? ordersData : []);
      if (isAdmin && Array.isArray(storesData)) {
        setPendingStores(
          storesData.filter((s: any) => !s.deletedAt && s.owner?.role !== "SELLER")
        );
      } else {
        setPendingStores([]);
      }
      if (isAdmin && Array.isArray(productsData)) {
        setPendingProducts(
          productsData.filter((p: any) => p.moderationStatus === "PENDING")
        );
      } else {
        setPendingProducts([]);
      }
      if (isAdmin && Array.isArray(certsData)) {
        setPendingCerts(
          certsData.filter((c: any) => c.moderationStatus === "PENDING")
        );
      } else {
        setPendingCerts([]);
      }
    } catch {
      setOrders([]);
      setPendingStores([]);
      setPendingProducts([]);
      setPendingCerts([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, [isOpen, isAdmin]);

  // Đếm số đơn cần chú ý (PENDING hoặc PACKING) + số gian hàng, sản phẩm & chứng nhận chờ duyệt (Admin)
  const pendingOrdersCount = orders.filter(
    (o) => o.status === "PENDING" || o.status === "PACKING"
  ).length;
  const pendingCount =
    pendingOrdersCount +
    (isAdmin
      ? pendingStores.length + pendingProducts.length + pendingCerts.length
      : 0);

  return (
    <div className="relative inline-block text-left" ref={dropdownRef}>
      {/* Nút quả chuông */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="relative p-2 rounded-xl text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors focus:outline-none"
        title={isAdmin ? "Thông báo sàn" : "Thông báo đơn hàng"}
      >
        <Bell className="h-5 w-5" />
        {pendingCount > 0 && (
          <span className="absolute top-1 right-1 flex h-4 w-4 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white ring-2 ring-white animate-pulse">
            {pendingCount > 9 ? "9+" : pendingCount}
          </span>
        )}
      </button>

      {/* Popover danh sách thông báo */}
      {isOpen && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-2xl shadow-xl border border-gray-100 py-1 z-50 animate-in fade-in slide-in-from-top-2 duration-150">
          <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="font-bold text-gray-900 text-sm">
                {isAdmin ? "Thông báo toàn sàn" : "Thông báo đơn hàng"}
              </span>
              {pendingCount > 0 && (
                <span className="bg-amber-100 text-amber-700 text-[11px] px-2 py-0.5 rounded-full font-semibold">
                  {pendingCount} {isAdmin ? "cần xử lý" : "cần xử lý"}
                </span>
              )}
            </div>
            <Link
              href={ordersUrl}
              onClick={() => setIsOpen(false)}
              className="text-xs text-emerald-600 hover:underline font-medium"
            >
              Xem tất cả
            </Link>
          </div>

          <div className="max-h-[360px] overflow-y-auto divide-y divide-gray-50">
            {isLoading ? (
              <div className="p-4 space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="flex gap-3 animate-pulse">
                    <div className="w-9 h-9 bg-gray-100 rounded-full shrink-0" />
                    <div className="flex-1 space-y-1.5 py-1">
                      <div className="h-3 bg-gray-100 rounded w-3/4" />
                      <div className="h-2.5 bg-gray-100 rounded w-1/2" />
                    </div>
                  </div>
                ))}
              </div>
            ) : orders.length === 0 &&
              (!isAdmin ||
                (pendingStores.length === 0 &&
                  pendingProducts.length === 0 &&
                  pendingCerts.length === 0)) ? (
              <div className="p-8 text-center">
                <Bell className="w-10 h-10 text-gray-200 mx-auto mb-2" />
                <p className="text-sm font-medium text-gray-700">Chưa có thông báo nào</p>
                <p className="text-xs text-gray-400 mt-1">
                  Khi phát sinh đơn hàng hoặc hồ sơ mới, thông báo sẽ hiển thị tại đây.
                </p>
              </div>
            ) : (
              <>
                {isAdmin &&
                  pendingCerts.slice(0, 3).map((cert) => (
                    <div
                      key={`cert-${cert.id}`}
                      onClick={() => {
                        setIsOpen(false);
                        router.push("/admin/products");
                      }}
                      className="p-3.5 bg-blue-50/50 hover:bg-blue-50 cursor-pointer transition-colors flex items-start gap-3"
                    >
                      <div className="p-2 rounded-xl shrink-0 bg-blue-100 text-blue-700">
                        <Award className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-bold text-blue-900 truncate">
                          Chứng nhận chờ xác thực: {cert.name}
                        </p>
                        <p className="text-xs text-gray-600 mt-0.5 line-clamp-2 leading-relaxed">
                          Sản phẩm {cert.productName} ({cert.storeName}). Bấm để xem ảnh & duyệt.
                        </p>
                        <div className="flex items-center gap-2 mt-1 text-[11px] text-gray-400">
                          <span className="font-semibold text-blue-600">Chờ kiểm duyệt</span>
                        </div>
                      </div>
                    </div>
                  ))}
                {isAdmin &&
                  pendingProducts.slice(0, 3).map((prod) => (
                    <div
                      key={`prod-${prod.id}`}
                      onClick={() => {
                        setIsOpen(false);
                        router.push("/admin/products");
                      }}
                      className="p-3.5 bg-amber-50/50 hover:bg-amber-50 cursor-pointer transition-colors flex items-start gap-3"
                    >
                      <div className="p-2 rounded-xl shrink-0 bg-amber-100 text-amber-700">
                        <Package className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-bold text-amber-900 truncate">
                          Sản phẩm mới chờ duyệt: {prod.name}
                        </p>
                        <p className="text-xs text-gray-600 mt-0.5 line-clamp-2 leading-relaxed">
                          Cửa hàng {prod.storeName || "Đối tác"} vừa gửi sản phẩm mới. Bấm để kiểm duyệt.
                        </p>
                        <div className="flex items-center gap-2 mt-1 text-[11px] text-gray-400">
                          <span>
                            {prod.createdAt
                              ? new Date(prod.createdAt).toLocaleDateString("vi-VN")
                              : "Mới gửi"}
                          </span>
                          <span>•</span>
                          <span className="font-semibold text-amber-600">Chờ kiểm duyệt</span>
                        </div>
                      </div>
                    </div>
                  ))}
                {isAdmin &&
                  pendingStores.slice(0, 3).map((store) => (
                    <div
                      key={`store-${store.id}`}
                      onClick={() => {
                        setIsOpen(false);
                        router.push("/admin/stores");
                      }}
                      className="p-3.5 bg-emerald-50/40 hover:bg-emerald-50 cursor-pointer transition-colors flex items-start gap-3"
                    >
                      <div className="p-2 rounded-xl shrink-0 bg-emerald-100 text-emerald-700">
                        <Store className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-bold text-emerald-900 truncate">
                          🏪 Gian hàng mới chờ duyệt: {store.name}
                        </p>
                        <p className="text-xs text-gray-600 mt-0.5 line-clamp-2 leading-relaxed">
                          Chủ cửa hàng {store.owner?.fullName || "Đối tác"} vừa gửi hồ sơ mở gian hàng. Bấm để kiểm duyệt ngay.
                        </p>
                        <div className="flex items-center gap-2 mt-1 text-[11px] text-gray-400">
                          <span>
                            {store.createdAt
                              ? new Date(store.createdAt).toLocaleDateString("vi-VN")
                              : "Mới gửi"}
                          </span>
                          <span>•</span>
                          <span className="font-semibold text-amber-600">Chờ phê duyệt</span>
                        </div>
                      </div>
                    </div>
                  ))}
                {[...orders]
                .sort((a, b) => {
                  const aReminded =
                    a.adminRemind &&
                    (a.status === "PENDING" || a.status === "PACKING")
                      ? 1
                      : 0;
                  const bReminded =
                    b.adminRemind &&
                    (b.status === "PENDING" || b.status === "PACKING")
                      ? 1
                      : 0;
                  return bReminded - aReminded;
                })
                .slice(0, 5)
                .map((order) => {
                const info = getNotificationInfo(order, isAdmin);
                const IconComponent = info.icon;
                const totalAmount =
                  order.totalAmount ||
                  order.items?.reduce(
                    (sum: number, item: any) =>
                      sum + item.quantity * item.priceAtPurchase,
                    0
                  ) || 0;

                return (
                  <div
                    key={order.id}
                    onClick={() => {
                      setIsOpen(false);
                      router.push(ordersUrl);
                    }}
                    className="p-3.5 hover:bg-gray-50 cursor-pointer transition-colors flex items-start gap-3"
                  >
                    <div
                      className={`p-2 rounded-xl shrink-0 ${info.iconBg} ${info.iconColor}`}
                    >
                      <IconComponent className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold text-gray-900 truncate">
                        {info.title}
                      </p>
                      <p className="text-xs text-gray-500 mt-0.5 line-clamp-2 leading-relaxed">
                        {info.desc}
                      </p>
                      <div className="flex items-center gap-2 mt-1 text-[11px] text-gray-400">
                        <span>
                          {new Date(order.createdAt).toLocaleTimeString("vi-VN", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })} - {new Date(order.createdAt).toLocaleDateString("vi-VN")}
                        </span>
                        <span>•</span>
                        <span className="font-semibold text-emerald-600">
                          {Number(totalAmount).toLocaleString("vi-VN")}đ
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
              </>
            )}
          </div>

          <div className="p-2 border-t border-gray-100 text-center bg-gray-50/50 rounded-b-2xl">
            <Link
              href={ordersUrl}
              onClick={() => setIsOpen(false)}
              className="text-xs text-gray-600 hover:text-emerald-600 font-medium inline-flex items-center gap-1 py-1"
            >
              {isAdmin ? "Vào trang Giám sát đơn hàng" : "Vào trang Quản lý đơn hàng"}
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
};