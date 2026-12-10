"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { PageContainer } from "@/components/layout/core";
import {
  OrderSuccessHero,
  OrderSummary,
  DeliveryInformation,
  PurchasedProducts,
  OrderTimeline,
  ActionButtons,
  RecommendedProducts,
} from "@/components/order-success";
import type { PurchasedOrderGroup } from "@/components/order-success";
import { AlertCircle, Info, Loader2 } from "lucide-react";
import { orderService } from "@/services/order.service";
import { formatOrderCode } from "@/utils/order";

// Tạm thời định nghĩa TimelineSteps ảo để map status thật vào
const getTimelineSteps = (status: string) => {
  return [
    {
      id: "1",
      label: "Đơn hàng đã đặt",
      date: "",
      isCompleted: true,
      isActive: status === "PENDING",
    },
    {
      id: "2",
      label: "Đang đóng gói",
      date: "",
      isCompleted: ["PACKING", "SHIPPING", "COMPLETED", "DELIVERED"].includes(
        status,
      ),
      isActive: status === "PACKING",
    },
    {
      id: "3",
      label: "Đang giao hàng",
      date: "",
      isCompleted: ["SHIPPING", "COMPLETED", "DELIVERED"].includes(status),
      isActive: status === "SHIPPING",
    },
    {
      id: "4",
      label: "Giao thành công",
      date: "",
      isCompleted: ["COMPLETED", "DELIVERED"].includes(status),
      isActive: status === "COMPLETED" || status === "DELIVERED",
    },
  ];
};

export const OrderSuccessClient = () => {
  const searchParams = useSearchParams();

  const code = searchParams.get("code");
  const message = searchParams.get("message");
  const orderId = searchParams.get("orderId");
  const orderIdsParam = searchParams.get("orderIds");

  const targetOrderIds = useMemo(() => {
    const rawIds = orderIdsParam ? orderIdsParam.split(",") : [orderId || ""];
    return Array.from(new Set(rawIds.map((id) => id.trim()).filter(Boolean)));
  }, [orderId, orderIdsParam]);

  const targetIdsKey = targetOrderIds.join(",");
  const isError = code && code !== "00";

  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (isError || targetOrderIds.length === 0) {
      setLoading(false);
      return;
    }

    const fetchOrders = async () => {
      try {
        const results = await Promise.all(
          targetOrderIds.map((id) => orderService.getOrderById(id)),
        );

        const mappedOrders = results.map((data: any) => {
          const shippingFee = data.shippingFee || 0;
          const totalAmount = data.totalAmount || 0;

          return {
            id: data.id,
            code: formatOrderCode(data.id, data.createdAt),
            createdAt: new Date(data.createdAt).toLocaleDateString("vi-VN"),
            totalAmount,
            subtotal: totalAmount - shippingFee,
            shippingFee,
            storeName: data.store?.name || "Cửa hàng Nông sản",
            date: new Date(data.createdAt).toISOString(),
            paymentMethod:
              data.payment?.provider === "VNPAY" ||
              data.paymentMethod === "VNPAY"
                ? "Cổng thanh toán VNPay"
                : "Thanh toán khi nhận hàng (COD)",
            status: data.status,
            discount: 0,
            products: (data.items || []).map((item: any) => {
              const product = item.product || item.batch?.product || {};
              return {
                id: product.id || item.productId || item.id,
                name: product.name || "Sản phẩm",
                price: item.priceAtPurchase || 0,
                quantity: item.quantity || 1,
                image: product.imageUrl || "/images/products/cachuabi.avif",
                store:
                  data.store?.name ||
                  product.store?.name ||
                  "Cửa hàng Nông sản",
                batch: item.batch
                  ? {
                      id: item.batch.id,
                      harvestDate: item.batch.harvestDate,
                      expiryDate: item.batch.expiryDate,
                    }
                  : undefined,
              };
            }),
            deliveryInfo: {
              name: data.receiverName || data.user?.fullName || "Khách hàng",
              phone: data.phone || data.user?.phone || "Không có",
              address: data.shippingAddress || "Không có",
            },
          };
        });

        setOrders(mappedOrders);
      } catch (error) {
        console.error("Lỗi lấy đơn hàng", error);
      } finally {
        setLoading(false);
      }
    };

    fetchOrders();
  }, [targetIdsKey, isError]);

  const primaryOrder = orders[0] || null;

  const aggregatedSummary = useMemo(() => {
    if (!primaryOrder) return null;

    const totalAmount = orders.reduce((sum, o) => sum + o.totalAmount, 0);
    const totalShippingFee = orders.reduce((sum, o) => sum + o.shippingFee, 0);
    const totalSubtotal = orders.reduce((sum, o) => sum + o.subtotal, 0);
    const orderCodes = orders.map((o) => o.code);
    const allProducts = orders.flatMap((o) => o.products);
    const orderGroups: PurchasedOrderGroup[] = orders.map((o) => ({
      id: o.id,
      code: o.code,
      storeName: o.storeName,
      shippingFee: o.shippingFee,
      totalAmount: o.totalAmount,
      products: o.products,
    }));

    return {
      mergedOrder: {
        ...primaryOrder,
        totalAmount,
        shippingFee: totalShippingFee,
        products: allProducts,
      },
      orderCodes,
      totalSubtotal,
      totalShippingFee,
      allProducts,
      orderGroups,
    };
  }, [orders, primaryOrder]);

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-600" />
      </div>
    );
  }

  return (
    <div className="bg-gray-50/50 min-h-screen pb-12 overflow-x-hidden">
      <PageContainer>
        {isError ? (
          <div className="py-20 text-center">
            <AlertCircle className="w-20 h-20 text-red-500 mx-auto mb-6" />
            <h1 className="text-3xl font-bold text-gray-900 mb-4">
              Thanh toán thất bại
            </h1>
            <p className="text-lg text-gray-600 mb-8">
              {message || "Giao dịch không thành công hoặc đã bị hủy."}
            </p>
            <ActionButtons
              orderId={targetOrderIds[0]}
              orderCount={targetOrderIds.length}
            />
          </div>
        ) : !aggregatedSummary ? (
          <div className="py-20 text-center">
            <AlertCircle className="w-20 h-20 text-red-500 mx-auto mb-6" />
            <h1 className="text-3xl font-bold text-gray-900 mb-4">
              Không tìm thấy đơn hàng
            </h1>
            <p className="text-lg text-gray-600 mb-8">
              Xin lỗi, chúng tôi không thể tải dữ liệu đơn hàng này.
            </p>
            <ActionButtons
              orderId={targetOrderIds[0]}
              orderCount={targetOrderIds.length}
            />
          </div>
        ) : (
          <>
            <OrderSuccessHero />

            {orders.length > 1 && (
              <div className="max-w-3xl mx-auto mb-2 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-start gap-3">
                <Info className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold">
                    Đơn hàng của bạn đã được tách thành {orders.length} đơn hàng
                    riêng theo từng cửa hàng
                  </span>{" "}
                  để các nhà vườn đóng gói và giao vận độc lập. Dưới đây là chi
                  tiết và tổng số tiền bạn đã thanh toán.
                </div>
              </div>
            )}

            <div className="mt-8">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                {/* Left Column (Timeline & Products) */}
                <div className="lg:col-span-7 flex flex-col gap-6">
                  <OrderTimeline
                    steps={getTimelineSteps(
                      aggregatedSummary.mergedOrder.status,
                    )}
                  />
                  <PurchasedProducts
                    products={aggregatedSummary.allProducts}
                    orderGroups={aggregatedSummary.orderGroups}
                  />
                </div>

                {/* Right Column (Summary & Delivery) */}
                <div className="lg:col-span-5 flex flex-col gap-6">
                  <OrderSummary
                    order={aggregatedSummary.mergedOrder}
                    orderCodes={aggregatedSummary.orderCodes}
                    subtotal={aggregatedSummary.totalSubtotal}
                    shippingFee={aggregatedSummary.totalShippingFee}
                  />
                  <DeliveryInformation
                    info={aggregatedSummary.mergedOrder.deliveryInfo}
                  />
                </div>
              </div>

              <ActionButtons
                orderId={aggregatedSummary.mergedOrder.id}
                orderCount={orders.length}
              />
            </div>

            {/* Recommended Products */}
            <RecommendedProducts />
          </>
        )}
      </PageContainer>
    </div>
  );
};
