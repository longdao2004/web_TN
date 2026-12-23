import React from "react";
import Link from "next/link";
import { Store } from "@/types/store";
import { Star, Package, ShieldCheck, MapPin } from "lucide-react";
import { Badge } from "@/components/ui";
import { TrustedStoreBadge } from "@/components/ui/TrustedStoreBadge";
import Image from "next/image";

interface StoreCardProps {
  store: Store;
}

export const StoreCard = ({ store }: StoreCardProps) => {
  return (
    <Link href={`/cua-hang/${store.slug}`} className="group block h-full">
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm hover:shadow-xl hover:border-emerald-100 transition-all duration-500 overflow-hidden h-full flex flex-col group-hover:-translate-y-1">
        {/* Banner: chỉ hiển thị ảnh bìa khi chủ gian hàng đã tự cập nhật */}
        <div className="relative h-32 w-full bg-gradient-to-br from-emerald-600 via-emerald-700 to-teal-700 overflow-hidden">
          {store.banner && (
            <Image
              src={store.banner}
              alt={`Banner ${store.name}`}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
              width={500}
              height={500}
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-black/15 to-transparent"></div>
          {/* Huy hiệu Cửa hàng uy tín góc trên bên phải Banner */}
          {store.isTrusted && (
            <div className="absolute top-3 right-3 z-10">
              <TrustedStoreBadge />
            </div>
          )}
        </div>

        {/* Content */}
        <div className="px-5 pb-6 flex-1 flex flex-col relative pt-12">
          {/* Logo (Overlapping Banner): hiển thị chữ cái đầu tên shop nếu chủ shop chưa tải logo */}
          <div className="absolute -top-10 left-5">
            <div className="w-20 h-20 rounded-xl shadow-md border-4 border-white bg-emerald-50 overflow-hidden flex items-center justify-center">
              {store.logo ? (
                <Image
                  src={store.logo}
                  alt={`Logo ${store.name}`}
                  className="w-full h-full object-cover"
                  width={500}
                  height={500}
                />
              ) : (
                <span className="text-2xl font-bold text-emerald-700 select-none">
                  {(store.name?.trim().charAt(0) || "S").toUpperCase()}
                </span>
              )}
            </div>
          </div>

          <div className="mb-3">
            <h3 className="font-bold text-gray-900 text-lg line-clamp-1 group-hover:text-emerald-600 transition-colors">
              {store.name}
            </h3>
            <p
              className="flex items-start gap-1 text-xs text-gray-500 line-clamp-2 mt-1"
              title={store.address || undefined}
            >
              <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
              <span>{store.address}</span>
            </p>
          </div>

          <div className="flex flex-wrap gap-2 mb-4">
            {store.certificates.slice(0, 2).map((cert, idx) => (
              <Badge
                key={idx}
                variant="secondary"
                className="bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-[10px] px-2 py-0.5 border-emerald-100"
              >
                <ShieldCheck className="w-3 h-3 mr-1" />
                {typeof cert === "string" ? cert : cert.name}
              </Badge>
            ))}
            {store.certificates.length > 2 && (
              <Badge
                variant="secondary"
                className="bg-gray-50 text-gray-600 text-[10px] px-2 py-0.5"
              >
                +{store.certificates.length - 2}
              </Badge>
            )}
          </div>

          <p className="text-sm text-gray-600 line-clamp-2 mb-4 flex-1">
            {store.description}
          </p>

          <div className="w-full h-px bg-gray-100 mb-4"></div>

          <div className="flex items-center justify-between text-sm mt-auto">
            <div className="flex items-center gap-1.5 text-gray-700">
              <Package className="w-4 h-4 text-emerald-600" />
              <span className="font-semibold">{store.productsCount}</span>
              <span className="text-gray-500 text-xs">sản phẩm</span>
            </div>

            <div className="flex items-center gap-1">
              {store.reviewsCount > 0 ? (
                <>
                  <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                  <span className="font-semibold text-gray-900">
                    {store.rating}
                  </span>
                  <span className="text-gray-400 text-xs">
                    ({store.reviewsCount})
                  </span>
                </>
              ) : (
                <span className="text-gray-400 text-xs italic">Chưa có đánh giá</span>
              )}
            </div>
          </div>
        </div>
      </div>
    </Link>
  );
};
