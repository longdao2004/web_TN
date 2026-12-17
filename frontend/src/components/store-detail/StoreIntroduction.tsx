import React from 'react';
import { Info } from 'lucide-react';

interface StoreIntroductionProps {
  introduction: string;
}

export const StoreIntroduction = ({ introduction }: StoreIntroductionProps) => {
  return (
    <div className="bg-white rounded-2xl p-6 sm:p-8 border border-gray-100 shadow-sm h-full animate-in slide-in-from-bottom-6 duration-700 fade-in delay-200">
      <h2 className="text-lg font-bold text-gray-900 mb-5 flex items-center gap-2">
        <Info className="w-5 h-5 text-emerald-600" />
        Giới thiệu cửa hàng
      </h2>
      
      {/* Hiển thị văn bản mô tả an toàn (không dùng dangerouslySetInnerHTML để phòng chống XSS) */}
      <div className="text-sm sm:text-base text-gray-600 leading-relaxed whitespace-pre-line break-words">
        {introduction}
      </div>
    </div>
  );
};
