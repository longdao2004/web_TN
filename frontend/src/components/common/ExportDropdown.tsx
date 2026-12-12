"use client";
import React from "react";
import { FileText, Loader2 } from "lucide-react";

interface ExportDropdownProps {
  label: string;
  icon?: React.ReactNode;
  variant?: "emerald" | "outline" | "rose";
  isLoading?: boolean;
  onExportWord: () => void | Promise<void>;
  title?: string;
}

export const ExportDropdown = ({
  label,
  icon,
  variant = "emerald",
  isLoading = false,
  onExportWord,
  title,
}: ExportDropdownProps) => {
  // Định kiểu màu sắc nút theo variant
  let btnClasses =
    "bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm shadow-emerald-200";
  if (variant === "outline") {
    btnClasses =
      "bg-white hover:bg-emerald-50 border border-emerald-600 text-emerald-700 shadow-xs";
  } else if (variant === "rose") {
    btnClasses =
      "bg-rose-50 hover:bg-rose-100 border border-rose-300 text-rose-700 shadow-xs";
  }

  return (
    <button
      type="button"
      disabled={isLoading}
      onClick={() => onExportWord()}
      title={title}
      className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl transition-all active:scale-95 cursor-pointer disabled:opacity-60 ${btnClasses}`}
    >
      {isLoading ? (
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
      ) : (
        icon || <FileText className="w-3.5 h-3.5" />
      )}
      <span>{isLoading ? "Đang xuất Word..." : `${label} (.docx)`}</span>
    </button>
  );
};