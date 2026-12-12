import React from "react";
import {
  HeroSection,
  CategoriesSection,
  ProductTabsSection, 
  // StoresSection, // Tạm ẩn khối Cửa hàng tiêu biểu trên Trang chủ (xem đầy đủ tại trang /cua-hang)
  BuyingProcessSection,
  BenefitsSection,
  ReviewsSection,
  NewsSection,
  NewsletterSection,
} from "@/components/home";

export default function HomePage() {
  return (
    <>
      <HeroSection />
      <CategoriesSection />
      
      {/* KHỐI SẢN PHẨM TABS THÔNG MINH */}
      <ProductTabsSection />

      {/* KHỐI CAM KẾT DỊCH VỤ (THAY THẾ BANNER SALE) */}
      <BenefitsSection />
      {/* Tạm ẩn khối Cửa hàng tiêu biểu ở Trang chủ để bố cục gọn hơn */}
      {/* <StoresSection /> */}
      <BuyingProcessSection />
      <ReviewsSection />
      <NewsSection />
      <NewsletterSection />
    </>
  );
}