import React from 'react';
import { Order } from '@/types/order';

interface OrderSummaryProps {
  order: Order;
  orderCodes?: string[];
  subtotal?: number;
  shippingFee?: number;
}

const STATUS_MAP: Record<string, { label: string; className: string }> = {
  PENDING: { label: 'Chờ xác nhận', className: 'bg-amber-100 text-amber-700' },
  PACKING: { label: 'Đang đóng gói', className: 'bg-blue-100 text-blue-700' },
  SHIPPING: { label: 'Đang giao hàng', className: 'bg-indigo-100 text-indigo-700' },
  COMPLETED: { label: 'Giao thành công', className: 'bg-emerald-100 text-emerald-700' },
  DELIVERED: { label: 'Giao thành công', className: 'bg-emerald-100 text-emerald-700' },
  CANCELLED: { label: 'Đã hủy', className: 'bg-red-100 text-red-700' },
};

export const OrderSummary = ({
  order,
  orderCodes,
  subtotal,
  shippingFee,
}: OrderSummaryProps) => {
  const statusInfo = STATUS_MAP[order.status] || {
    label: order.status,
    className: 'bg-amber-100 text-amber-700',
  };

  const finalShipping = shippingFee ?? order.shippingFee ?? 0;
  const finalSubtotal = subtotal ?? Math.max(0, order.totalAmount - finalShipping);
  const codes = orderCodes && orderCodes.length > 0 ? orderCodes : [order.code];

  return (
    <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm animate-in slide-in-from-bottom-4 duration-500 fade-in">
      <h2 className="text-lg font-bold text-gray-900 mb-4">Thông tin đơn hàng</h2>

      <div className="flex flex-col gap-3">
        <div className="flex justify-between items-start py-2 border-b border-gray-50 gap-4">
          <span className="text-gray-500 text-sm whitespace-nowrap">
            {codes.length > 1 ? `Mã đơn hàng (${codes.length} đơn)` : 'Mã đơn hàng'}
          </span>
          <div className="flex flex-wrap justify-end gap-1.5">
            {codes.map((c) => (
              <span
                key={c}
                className="font-semibold text-gray-900 text-sm bg-gray-100 px-2 py-0.5 rounded-md"
              >
                {c}
              </span>
            ))}
          </div>
        </div>

        <div className="flex justify-between items-center py-2 border-b border-gray-50">
          <span className="text-gray-500 text-sm">Ngày đặt</span>
          <span className="font-medium text-gray-900">{order.createdAt}</span>
        </div>

        <div className="flex justify-between items-center py-2 border-b border-gray-50">
          <span className="text-gray-500 text-sm">Trạng thái</span>
          <span className={`px-2.5 py-1 text-xs font-semibold rounded-full ${statusInfo.className}`}>
            {statusInfo.label}
          </span>
        </div>

        <div className="flex justify-between items-center py-2 border-b border-gray-50">
          <span className="text-gray-500 text-sm">Tiền sản phẩm</span>
          <span className="font-medium text-gray-900">
            {finalSubtotal.toLocaleString('vi-VN')}đ
          </span>
        </div>

        <div className="flex justify-between items-center py-2 border-b border-gray-50">
          <span className="text-gray-500 text-sm">
            {codes.length > 1 ? `Tổng phí vận chuyển (${codes.length} shop)` : 'Phí vận chuyển'}
          </span>
          <span className="font-medium text-gray-900">
            {finalShipping > 0 ? `${finalShipping.toLocaleString('vi-VN')}đ` : 'Miễn phí'}
          </span>
        </div>

        <div className="flex justify-between items-center py-2 border-b border-gray-50">
          <span className="text-gray-500 text-sm">Tổng thanh toán</span>
          <span className="text-lg font-black text-emerald-600">
            {order.totalAmount.toLocaleString('vi-VN')}đ
          </span>
        </div>

        <div className="flex justify-between items-start py-2">
          <span className="text-gray-500 text-sm whitespace-nowrap mr-4">Phương thức</span>
          <span className="font-medium text-gray-900 text-right text-sm">
            {order.paymentMethod}
          </span>
        </div>
      </div>
    </div>
  );
};