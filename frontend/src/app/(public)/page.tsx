import React from "react";
import {
  HeroSection,
  CategoriesSection,
  ProductTabsSection, 
  StoresSection,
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
      <StoresSection />
      <BuyingProcessSection />
      <ReviewsSection />
      <NewsSection />
      <NewsletterSection />
    </>
  );
}