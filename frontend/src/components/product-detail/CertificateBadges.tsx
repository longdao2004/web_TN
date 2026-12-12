"use client";
import React, { useState } from "react";
import { ShieldCheck, CheckCircle2, Info, X, Eye } from "lucide-react";
import { Certificate } from "@/types/product-detail";

interface CertificateBadgesProps {
  certificates?: Certificate[];
}

// Kiểm tra xem đường dẫn ảnh chứng nhận có phải ảnh thật do shop tải lên hay không
// (Loại bỏ ảnh mẫu demo cũ của Cloudinary để không hiển thị ảnh giả ra phía Người mua)
const isRealCertificateImage = (url?: string): boolean => {
  if (!url?.trim()) return false;
  return !url.includes("res.cloudinary.com/demo/") && !url.endsWith("/sample.jpg");
};

export const CertificateBadges = ({ certificates }: CertificateBadgesProps) => {
  const [selectedCert, setSelectedCert] = useState<Certificate | null>(null);
  const hasCertificates = certificates && certificates.length > 0;

  return (
    <div className="flex flex-wrap items-center gap-2.5 py-1">
      {/* TIÊU ĐỀ: CHỨNG NHẬN */}
      <div className="flex items-center gap-1.5 text-xs font-bold text-gray-700 uppercase tracking-wide shrink-0">
        <ShieldCheck className="h-4 w-4 text-emerald-600" />
        <span>Chứng nhận:</span>
      </div>

      {/* TRƯỜNG HỢP 1: SẢN PHẨM CÓ CHỨNG NHẬN ĐÃ ĐƯỢC ADMIN XÁC THỰC */}
      {hasCertificates ? (
        <div className="flex flex-wrap items-center gap-2.5">
          {certificates.map((cert) => {
            const hasRealImage = isRealCertificateImage(cert.image);
            return (
              <button
                key={cert.id}
                type="button"
                onClick={() => setSelectedCert(cert)}
                title="Bấm để phóng to xem giấy chứng nhận đã được AgriMarket kiểm duyệt"
                className="group inline-flex items-center gap-2.5 p-1.5 pr-3 rounded-xl bg-emerald-50/80 border border-emerald-200 hover:bg-emerald-100/80 hover:border-emerald-300 transition-all cursor-pointer text-left shadow-2xs"
              >
                {/* Ảnh thu nhỏ (thumbnail 36x36) của giấy chứng nhận thật để người mua nhận diện ngay */}
                {hasRealImage ? (
                  <div className="relative w-9 h-9 rounded-lg overflow-hidden border border-emerald-200 bg-white shrink-0">
                    <img
                      src={cert.image}
                      alt={`Ảnh chứng nhận ${cert.name}`}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                    />
                  </div>
                ) : (
                  <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
                    <CheckCircle2 className="h-4 w-4" />
                  </div>
                )}

                <div className="leading-tight">
                  <div className="flex items-center gap-1 text-xs font-bold text-emerald-800">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                    <span>{cert.name}</span>
                  </div>
                  <div className="flex items-center gap-1 text-[11px] text-emerald-600 font-medium mt-0.5">
                    <Eye className="h-3 w-3" />
                    <span>{hasRealImage ? "Xem giấy CN" : "Xem chi tiết"}</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        /* TRƯỜNG HỢP 2: SẢN PHẨM CHƯA CÓ CHỨNG NHẬN ĐƯỢC DUYỆT */
        <div
          title="Sản phẩm từ trang trại hộ gia đình truyền thống, chưa đăng ký kiểm định VietGAP/OCOP chính thức."
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gray-100 border border-gray-200 text-gray-600 text-xs font-medium cursor-default hover:bg-gray-200/70 transition-colors"
        >
          <Info className="h-3.5 w-3.5 text-gray-400" />
          <span>Chưa đăng ký chứng nhận</span>
        </div>
      )}

      {/* MODAL XEM ẢNH & THÔNG TIN GIẤY CHỨNG NHẬN ĐÃ XÁC THỰC */}
      {selectedCert && (
        <div
          onClick={() => setSelectedCert(null)}
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl"
          >
            <div className="p-4 border-b border-gray-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-600" />
                <h3 className="font-bold text-gray-900 text-base">
                  Chứng nhận {selectedCert.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCert(null)}
                className="p-1.5 text-gray-400 hover:text-gray-700 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {/* Chỉ hiển thị ảnh khi là bản chụp/scan chứng nhận thật, ẩn ảnh mẫu demo cũ */}
              {isRealCertificateImage(selectedCert.image) ? (
                <div className="bg-gray-50 rounded-xl p-2 border border-gray-200">
                  <img
                    src={selectedCert.image}
                    alt={`Giấy chứng nhận ${selectedCert.name}`}
                    className="max-h-72 mx-auto rounded-lg object-contain"
                  />
                </div>
              ) : (
                <div className="bg-gray-50 rounded-xl p-4 border border-dashed border-gray-200 text-center text-xs text-gray-500">
                  Chứng nhận này hiện chưa cập nhật bản scan ảnh giấy tờ.
                </div>
              )}

              <div className="bg-emerald-50/60 border border-emerald-100 rounded-xl p-4 space-y-1.5 text-sm">
                <p className="text-xs font-semibold text-emerald-700 flex items-center gap-1">
                  <CheckCircle2 className="w-4 h-4" /> Đã được Ban quản trị AgriMarket kiểm duyệt
                </p>
                <p className="text-gray-700">
                  Cơ quan cấp: <strong>{selectedCert.issuedBy || "Chưa cập nhật"}</strong>
                </p>
                <p className="text-gray-700">
                  Ngày cấp:{" "}
                  <strong>
                    {selectedCert.issuedDate
                      ? new Date(selectedCert.issuedDate).toLocaleDateString("vi-VN")
                      : "Chưa cập nhật"}
                  </strong>
                </p>
                <p className="text-gray-700">
                  Hạn hiệu lực:{" "}
                  <strong>
                    {selectedCert.expiryDate
                      ? new Date(selectedCert.expiryDate).toLocaleDateString("vi-VN")
                      : "Chưa cập nhật"}
                  </strong>
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
