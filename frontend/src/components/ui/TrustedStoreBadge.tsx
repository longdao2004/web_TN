import React from "react";
import { Award } from "lucide-react";

interface TrustedStoreBadgeProps {
  className?: string;
  size?: "sm" | "md";
}

/**
 * Huy hiệu "Cửa hàng uy tín" tự động cấp theo 4 tiêu chí:
 * - Đơn hoàn thành >= 3
 * - Đánh giá thật >= 4.5 sao (>= 1 lượt đánh giá)
 * - Tỷ lệ hủy lỗi do Shop <= 20%
 * - Có ít nhất 1 chứng nhận nông sản hợp lệ
 */
export const TrustedStoreBadge = ({
  className = "",
  size = "sm",
}: TrustedStoreBadgeProps) => {
  const sizeClass =
    size === "md"
      ? "px-3 py-1 text-xs gap-1.5"
      : "px-2.5 py-0.5 text-[11px] gap-1";

  return (
    <span
      title="Cửa hàng uy tín: đạt chuẩn đơn hoàn thành, đánh giá >= 4.5 sao, tỷ lệ hủy lỗi shop <= 20% và có chứng nhận nông sản hợp lệ"
      className={`inline-flex items-center font-bold rounded-full bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-sm shrink-0 ${sizeClass} ${className}`}
    >
      <Award className={size === "md" ? "w-3.5 h-3.5" : "w-3 h-3"} />
      Cửa hàng uy tín
    </span>
  );
};
