import React from "react";
import { OrderProduct } from "@/types/order";
import Image from "next/image";
import { Store, Layers } from "lucide-react";
import { formatBatchCode } from "@/utils/order";

export interface PurchasedOrderGroup {
  id: string;
  code: string;
  storeName: string;
  shippingFee: number;
  totalAmount: number;
  products: OrderProduct[];
}

interface PurchasedProductsProps {
  products: OrderProduct[];
  orderGroups?: PurchasedOrderGroup[];
}

export const PurchasedProducts = ({
  products,
  orderGroups,
}: PurchasedProductsProps) => {
  return (
    <div className="bg-white rounded-2xl p-5 sm:p-6 border border-gray-100 shadow-sm animate-in slide-in-from-bottom-8 duration-700 fade-in">
      <h2 className="text-lg font-bold text-gray-900 mb-4">Sản phẩm đã mua</h2>

      {orderGroups && orderGroups.length > 0 ? (
        <div className="flex flex-col gap-5">
          {orderGroups.map((group) => (
            <div
              key={group.id}
              className="rounded-xl border border-gray-100 bg-gray-50/40 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-gray-100">
                <div className="flex items-center gap-2 text-sm font-semibold text-gray-800">
                  <Store className="w-4 h-4 text-emerald-600" />
                  <span>{group.storeName}</span>
                </div>
                <span className="text-xs font-semibold text-gray-600 bg-white px-2.5 py-1 rounded-md border border-gray-200">
                  {group.code}
                </span>
              </div>

              <div className="flex flex-col gap-4">
                {group.products.map((product, idx) => (
                  <div key={`${group.id}-${product.id}-${idx}`} className="flex gap-4 items-center">
                    <div className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden bg-white flex-shrink-0 border border-gray-100">
                      <Image
                        src={product.image}
                        alt={product.name}
                        className="w-full h-full object-cover"
                        width={500}
                        height={500}
                      />
                    </div>

                    <div className="flex-1 flex flex-col justify-center min-w-0">
                      <h3 className="text-sm sm:text-base font-semibold text-gray-900 truncate">
                        {product.name}
                      </h3>
                      {product.batch && (
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-gray-500">
                          <span className="inline-flex items-center gap-1 font-mono font-semibold text-emerald-700 bg-emerald-50 border border-emerald-100 px-1.5 py-0.5 rounded">
                            <Layers className="w-3 h-3" />
                            {formatBatchCode(product.name, product.batch.harvestDate, product.batch.id)}
                          </span>
                          {product.batch.expiryDate && (
                            <span>
                              HSD: {new Date(product.batch.expiryDate).toLocaleDateString("vi-VN")}
                            </span>
                          )}
                        </div>
                      )}
                      <div className="flex justify-between items-center mt-2">
                        <div className="text-gray-500 text-sm">
                          {product.price.toLocaleString("vi-VN")}đ{" "}
                          <span className="text-gray-400 mx-1">x</span>{" "}
                          <span className="font-medium text-gray-700">
                            {product.quantity}
                          </span>
                        </div>
                        <div className="font-bold text-emerald-600">
                          {(product.price * product.quantity).toLocaleString("vi-VN")}đ
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-3 pt-3 border-t border-gray-100 flex flex-wrap justify-between items-center gap-2 text-xs sm:text-sm text-gray-600">
                <span>
                  Phí vận chuyển:{" "}
                  <strong className="text-gray-900">
                    {group.shippingFee > 0
                      ? `${group.shippingFee.toLocaleString("vi-VN")}đ`
                      : "Miễn phí"}
                  </strong>
                </span>
                <span>
                  Thành tiền đơn shop:{" "}
                  <strong className="text-emerald-600">
                    {group.totalAmount.toLocaleString("vi-VN")}đ
                  </strong>
                </span>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {products.map((product) => (
            <div key={product.id} className="flex gap-4 items-center">
              <div className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden bg-gray-50 flex-shrink-0 border border-gray-100">
                <Image
                  src={product.image}
                  alt={product.name}
                  className="w-full h-full object-cover"
                  width={500}
                  height={500}
                />
              </div>

              <div className="flex-1 flex flex-col justify-center min-w-0">
                <h3 className="text-sm sm:text-base font-semibold text-gray-900 truncate">
                  {product.name}
                </h3>
                {product.batch && (
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-gray-500">
                    <span className="inline-flex items-center gap-1 font-mono font-semibold text-emerald-700 bg-emerald-50 border border-emerald-100 px-1.5 py-0.5 rounded">
                      <Layers className="w-3 h-3" />
                      {formatBatchCode(product.name, product.batch.harvestDate, product.batch.id)}
                    </span>
                    {product.batch.expiryDate && (
                      <span>
                        HSD: {new Date(product.batch.expiryDate).toLocaleDateString("vi-VN")}
                      </span>
                    )}
                  </div>
                )}
                <div className="flex justify-between items-center mt-2">
                  <div className="text-gray-500 text-sm">
                    {product.price.toLocaleString("vi-VN")}đ{" "}
                    <span className="text-gray-400 mx-1">x</span>{" "}
                    <span className="font-medium text-gray-700">
                      {product.quantity}
                    </span>
                  </div>
                  <div className="font-bold text-emerald-600">
                    {(product.price * product.quantity).toLocaleString("vi-VN")}đ
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};