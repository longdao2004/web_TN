"use client";
import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { PageContainer, Section } from "@/components/layout/core";
import { categoryService } from "@/services/category.service";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Image from "next/image";

export const CategoriesSection = () => {
  const [categories, setCategories] = useState<any[]>([]);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    categoryService.getAllCategories().then(setCategories).catch(console.error);
  }, []);

  const getCategoryImage = (name: string) => {
    if (!name) return "/images/categories/carot.avif";
    const lowerName = name.toLowerCase();
    if (lowerName.includes("sữa")) return "/images/products/sua.jpg";
    if (lowerName.includes("sấy")) return "/images/products/hoaquasay.jpg";
    if (lowerName.includes("vùng miền") || lowerName.includes("đặc sản"))
      return "/images/products/hoaqua.avif";
    if (lowerName.includes("rau") || lowerName.includes("củ"))
      return "/images/categories/carot.avif";
    if (lowerName.includes("trái cây") || lowerName.includes("quả"))
      return "/images/categories/traicay.avif";
    if (lowerName.includes("thịt")) return "/images/categories/thit.avif";
    if (lowerName.includes("hải sản") || lowerName.includes("cá"))
      return "/images/categories/ca.avif";
    if (lowerName.includes("gạo") || lowerName.includes("ngũ cốc"))
      return "/images/categories/gao.avif";
    if (lowerName.includes("gia vị")) return "/images/categories/giavi.avif";

    // Ảnh mặc định nếu không khớp từ khóa
    return "/images/categories/carot.avif";
  };

  // Trượt ngang khi có nhiều hơn 16 danh mục (kiểu 2 hàng kéo ngang giống Shopee)
  const handleScroll = (direction: "left" | "right") => {
    if (!scrollContainerRef.current) return;
    const distance = scrollContainerRef.current.clientWidth * 0.8;
    scrollContainerRef.current.scrollBy({
      left: direction === "right" ? distance : -distance,
      behavior: "smooth",
    });
  };

  // Tự động co giãn số cột theo số lượng danh mục để luôn cân đối từ 4 danh mục đến nhiều danh mục
  const useHorizontalSlider = categories.length > 16;
  const getGridColsClass = () => {
    const count = categories.length;
    if (count <= 4) return "grid-cols-2 sm:grid-cols-4";
    if (count === 5) return "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5";
    if (count <= 6) return "grid-cols-2 sm:grid-cols-3 lg:grid-cols-6";
    if (count <= 12) return "grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6";
    return "grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-8";
  };

  return (
    <Section bgClass="bg-gray-50/70" className="py-8 sm:py-10">
      <PageContainer>
        {/* Khung danh mục trắng chia ô viền mảnh theo phong cách Shopee */}
        <div className="bg-white rounded-xl border border-gray-200/80 shadow-2xs overflow-hidden">
          {/* Thanh tiêu đề DANH MỤC */}
          <div className="px-5 sm:px-6 py-4 border-b border-gray-100 flex items-center justify-between">
            <h2 className="text-sm sm:text-base font-bold uppercase tracking-wide text-gray-600">
              Danh mục
            </h2>
            {categories.length > 0 && (
              <span className="text-xs text-gray-400 font-medium">
                {categories.length} danh mục
              </span>
            )}
          </div>

          {/* Khu vực lưới ô danh mục: hiển thị ĐẦY ĐỦ tất cả danh mục, không cắt mất danh mục cũ */}
          <div className="relative group/slider">
            {useHorizontalSlider ? (
              <>
                {/* Nút trượt trái / phải khi có trên 16 danh mục (lưới 2 hàng ngang giống Shopee) */}
                <button
                  type="button"
                  onClick={() => handleScroll("left")}
                  aria-label="Xem danh mục trước"
                  className="hidden sm:flex items-center justify-center w-9 h-9 rounded-full bg-white border border-gray-200 shadow-md text-gray-600 hover:text-[var(--color-primary)] hover:scale-105 transition absolute left-2 top-1/2 -translate-y-1/2 z-20 cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleScroll("right")}
                  aria-label="Xem danh mục tiếp theo"
                  className="hidden sm:flex items-center justify-center w-9 h-9 rounded-full bg-white border border-gray-200 shadow-md text-gray-600 hover:text-[var(--color-primary)] hover:scale-105 transition absolute right-2 top-1/2 -translate-y-1/2 z-20 cursor-pointer"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>

                <div
                  ref={scrollContainerRef}
                  className="grid grid-rows-2 grid-flow-col auto-cols-[130px] sm:auto-cols-[140px] overflow-x-auto scroll-smooth"
                >
                  {categories.map((category) => (
                    <Link
                      key={category.id}
                      href={`/san-pham?category=${category.id}`}
                      className="group relative flex flex-col items-center justify-start gap-2.5 bg-white px-3 py-4 text-center border-r border-b border-gray-100 hover:border-gray-200 hover:shadow-md hover:z-10 transition-all duration-200"
                    >
                      <div className="relative h-16 w-16 sm:h-20 sm:w-20 overflow-hidden rounded-full bg-gray-50 border border-gray-100 shrink-0">
                        {/* Ưu tiên ảnh thật do Admin tải lên; nếu danh mục cũ chưa tải thì dùng ảnh theo từ khóa */}
                        <Image
                          src={category.imageUrl || getCategoryImage(category.name)}
                          alt={category.name}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                          width={200}
                          height={200}
                        />
                      </div>
                      <h3 className="text-xs sm:text-sm font-medium text-gray-700 group-hover:text-[var(--color-primary)] transition-colors line-clamp-2 leading-snug">
                        {category.name}
                      </h3>
                    </Link>
                  ))}
                </div>
              </>
            ) : (
              /* Lưới chia ô vuông vắn: 4 danh mục nằm gọn 1 hàng, thêm nhiều tự xuống 2 hàng kiểu Shopee */
              <div className={`grid ${getGridColsClass()}`}>
                {categories.map((category) => (
                  <Link
                    key={category.id}
                    href={`/san-pham?category=${category.id}`}
                    className="group relative flex flex-col items-center justify-start gap-3 bg-white px-3 py-5 text-center border-r border-b border-gray-100 hover:border-gray-200 hover:shadow-md hover:z-10 transition-all duration-200"
                  >
                    <div className="relative h-18 w-18 sm:h-20 sm:w-20 overflow-hidden rounded-full bg-gray-50 border border-gray-100 shrink-0">
                      {/* Ưu tiên ảnh thật do Admin tải lên; nếu danh mục cũ chưa tải thì dùng ảnh theo từ khóa */}
                      <Image
                        src={category.imageUrl || getCategoryImage(category.name)}
                        alt={category.name}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        width={200}
                        height={200}
                      />
                    </div>
                    <h3 className="text-xs sm:text-sm font-medium text-gray-700 group-hover:text-[var(--color-primary)] transition-colors line-clamp-2 leading-snug">
                      {category.name}
                    </h3>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </PageContainer>
    </Section>
  );
};
