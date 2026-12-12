import React from "react";
import { Star } from "lucide-react";
import { ProductDetail } from "@/types/product-detail";
import { Badge } from "@/components/ui";
import { formatProductCode } from "@/utils/order";

interface ProductInfoProps {
  product: ProductDetail;
}

export const ProductInfo = ({ product }: ProductInfoProps) => {
  const formatPrice = (price: number) => {
    return new Intl.NumberFormat("vi-VN", {
      style: "currency",
      currency: "VND",
    }).format(price);
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Badges: Bổ sung huy hiệu Lô mới về / Hết hạn */}
      <div className="flex items-center gap-2 flex-wrap">
        {/* Huy hiệu bo tròn báo Hết hạn */}
        {product.isExpired && (
          <span className="inline-flex items-center gap-1 bg-red-600 text-white text-xs font-extrabold px-3 py-1 rounded-full shadow-xs">
            Hết hạn
          </span>
        )}
        {product.isNewBatch && !product.isExpired && (
          <span className="inline-flex items-center gap-1 bg-emerald-600 text-white text-xs font-extrabold px-3 py-1 rounded-full shadow-xs">
            🌿 Lô mới về
          </span>
        )}
        {product.isOrganic && (
          <Badge className="bg-emerald-500 text-white font-bold" size="sm">
            Hữu cơ
          </Badge>
        )}
        {product.isFeatured && (
          <Badge variant="primary" size="sm">
            Nổi bật
          </Badge>
        )}
      </div>

      {/* Title */}
      <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 leading-tight">
        {product.name}
      </h1>

      {/* Ratings & Meta */}
      <div className="flex flex-wrap items-center gap-4 text-sm">
        <div className="flex items-center gap-1.5">
          <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
          {/* Đồng bộ hiển thị số sao có 1 chữ số thập phân (5.0) */}
          <span className="font-bold text-gray-900">{Number(product.rating || 5).toFixed(1)}</span>
          <span className="text-gray-500">
            ({product.reviewCount} đánh giá)
          </span>
        </div>

        <div className="w-px h-4 bg-gray-300 hidden sm:block"></div>

        {/* Hiển thị số lượng đã bán của riêng lô hàng mới nhất (lô mới nhập chưa có đơn sẽ là 0) */}
        <div className="text-gray-500">
          Đã bán{" "}
          <span className="font-semibold text-gray-900">
            {product.latestBatchSoldCount ?? 0}
          </span>
        </div>

        <div className="w-px h-4 bg-gray-300 hidden sm:block"></div>

        {/* ĐÃ SỬA: Dùng formatProductCode đồng bộ với Kênh người bán */}
        <div className="text-gray-500">
          Mã SP:{" "}
          <span className="font-semibold text-gray-900 font-mono">
            {formatProductCode(product.name, product.id)}
          </span>
        </div>
      </div>

      {/* Price */}
      <div className="mt-4 p-4 rounded-2xl bg-gray-50 flex items-end gap-3 flex-wrap">
        <div className="flex items-baseline gap-1.5">
          <span className="text-3xl sm:text-4xl font-extrabold text-[var(--color-primary)] tracking-tight">
            {formatPrice(product.salePrice || product.price)}
          </span>
          <span className="text-base sm:text-lg font-semibold text-gray-500">
            / {product.unit || "kg"}
          </span>
        </div>

        {/* Ẩn tag giảm giá nếu giá bán bằng giá gốc */}
        {product.salePrice && product.salePrice < product.price && (
          <div className="flex items-center gap-2 mb-1">
            <span className="text-lg text-gray-400 line-through font-medium">
              {formatPrice(product.price)}
            </span>
            <Badge variant="danger" className="font-bold rounded-md">
              -{product.discount || 0}%
            </Badge>
          </div>
        )}
      </div>
    </div>
  );
};