// frontend/src/utils/docxExport.ts
import {
  Document,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
  AlignmentType,
  BorderStyle,
} from "docx";
import { formatOrderCode, formatBatchCode, formatProductCode } from "./order";

//  Hàm phụ trợ: Tải file Blob về máy người dùng
export const saveDocxBlob = async (doc: Document, filename: string) => {
  const blob = await Packer.toBlob(doc);
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${filename}.docx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(url);
};

// =========================================================================
// 1. BIÊN BẢN KIỂM KÊ KHO NÔNG SẢN & XỬ LÝ LÔ HÀNG CẬN HẠN (.DOCX)
// =========================================================================
export const exportWarehouseDocx = async (
  enrichedBatches: any[],
  expiredLossValue: number,
  expiringSoonCount: number,
  storeName: string
) => {
  const today = new Date();
  const dateStr = `Ngày ${today.getDate()} tháng ${today.getMonth() + 1} năm ${today.getFullYear()}`;

  // Tạo các hàng trong bảng dữ liệu
  const tableRows = [
    // Header bảng
    new TableRow({
      children: [
        createTableCell("STT", true, "F3F4F6", 6),
        createTableCell("Tên nông sản", true, "F3F4F6", 24),
        createTableCell("Mã lô hàng", true, "F3F4F6", 18),
        createTableCell("Hạn dùng", true, "F3F4F6", 12),
        createTableCell("Tồn kho", true, "F3F4F6", 10),
        createTableCell("Đơn giá", true, "F3F4F6", 14),
        createTableCell("Mức độ rủi ro", true, "F3F4F6", 16),
      ],
    }),
    // Dữ liệu từng lô hàng
    ...enrichedBatches.map((b, idx) => {
      return new TableRow({
        children: [
          createTableCell((idx + 1).toString(), false, undefined, 6, AlignmentType.CENTER),
          createTableCell(b.productName, false, undefined, 24),
          createTableCell(b.batchCode, false, undefined, 18, AlignmentType.CENTER),
          createTableCell(new Date(b.expiryDate).toLocaleDateString("vi-VN"), false, undefined, 12, AlignmentType.CENTER),
          createTableCell(`${b.stock} ${b.unit}`, false, undefined, 10, AlignmentType.RIGHT),
          createTableCell(`${b.price.toLocaleString("vi-VN")}đ`, false, undefined, 14, AlignmentType.RIGHT),
          createTableCell(b.riskLevel, false, b.isExpired ? "FEE2E2" : b.isExpiringSoon ? "FEF3C7" : undefined, 16, AlignmentType.CENTER),
        ],
      });
    }),
  ];

  const doc = new Document({
    sections: [
      {
        children: [
          // Tiêu ngữ
          /*
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [
              new TextRun({ text: "CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM", bold: true, size: 24 }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [
              new TextRun({ text: "Độc lập - Tự do - Hạnh phúc", bold: true, size: 24, underline: {} }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 200 },
            children: [new TextRun({ text: "---o0o---", size: 20 })],
          }),
          */
          // Tiêu đề biên bản
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [
              new TextRun({
                text: "BIÊN BẢN KIỂM KÊ KHO NÔNG SẢN VÀ LÔ HÀNG CẬN HẠN",
                bold: true,
                size: 28,
                color: "15803D", // Màu xanh lá đậm
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 200 },
            children: [new TextRun({ text: `(Gian hàng: ${storeName} — Thời gian: ${dateStr})`, italics: true, size: 20 })],
          }),

          // Bảng dữ liệu kiểm kho
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: tableRows,
          }),

          // Tổng kết hao hụt
          new Paragraph({
            spacing: { before: 200 },
            children: [
              new TextRun({ text: `• Tổng số lô hàng kiểm kê: `, bold: true }),
              new TextRun({ text: `${enrichedBatches.length} lô` }),
            ],
          }),
          new Paragraph({
            children: [
              new TextRun({ text: `• Số lô cận hạn (<= 7 ngày): `, bold: true }),
              new TextRun({ text: `${expiringSoonCount} lô (Đề xuất hạ giá xả hàng ngay)` }),
            ],
          }),
          new Paragraph({
            spacing: { after: 300 },
            children: [
              new TextRun({ text: `• Thiệt hại do hàng hết hạn tiêu hủy: `, bold: true, color: "DC2626" }),
              new TextRun({ text: `${expiredLossValue.toLocaleString("vi-VN")} VNĐ`, bold: true, color: "DC2626" }),
            ],
          }),

          // Khung chữ ký hai bên
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            borders: {
              top: { style: BorderStyle.NONE },
              bottom: { style: BorderStyle.NONE },
              left: { style: BorderStyle.NONE },
              right: { style: BorderStyle.NONE },
              insideHorizontal: { style: BorderStyle.NONE },
              insideVertical: { style: BorderStyle.NONE },
            },
            rows: [
              new TableRow({
                children: [
                  new TableCell({
                    width: { size: 50, type: WidthType.PERCENTAGE },
                    children: [
                      new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "NGƯỜI LẬP BIÊN BẢN", bold: true })] }),
                      new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "(Ký, ghi rõ họ tên)", italics: true, size: 18 })] }),
                    ],
                  }),
                  new TableCell({
                    width: { size: 50, type: WidthType.PERCENTAGE },
                    children: [
                      new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "ĐẠI DIỆN GIAN HÀNG / THỦ KHO", bold: true })] }),
                      new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "(Ký, đóng dấu nếu có)", italics: true, size: 18 })] }),
                    ],
                  }),
                ],
              }),
            ],
          }),
        ],
      },
    ],
  });

  const timestamp = formatLocalDateStamp(today);
  await saveDocxBlob(doc, `Bien_Ban_Kiem_Kho_${timestamp}`);
};

// =========================================================================
// 2. BẢNG KÊ CHI TIẾT ĐƠN HÀNG TRONG KỲ (.DOCX)
// =========================================================================
export const exportOrdersDocx = async (orders: any[], storeName: string) => {
  const today = new Date();
  const dateStr = `Ngày ${today.getDate()} tháng ${today.getMonth() + 1} năm ${today.getFullYear()}`;

  const statusMap: Record<string, string> = {
    PENDING: "Chờ xác nhận",
    PACKING: "Đang đóng gói",
    SHIPPING: "Đang giao hàng",
    COMPLETED: "Hoàn thành",
    CANCELLED: "Đã hủy",
  };

  const tableRows = [
    new TableRow({
      children: [
        createTableCell("STT", true, "F3F4F6", 5, AlignmentType.CENTER),
        createTableCell("Mã đơn", true, "F3F4F6", 15, AlignmentType.CENTER),
        createTableCell("Ngày đặt", true, "F3F4F6", 11, AlignmentType.CENTER),
        createTableCell("Người nhận", true, "F3F4F6", 15),
        createTableCell("Tiền SP", true, "F3F4F6", 12, AlignmentType.RIGHT),
        createTableCell("Phí ship", true, "F3F4F6", 10, AlignmentType.RIGHT),
        createTableCell("Phí sàn 5%", true, "F3F4F6", 10, AlignmentType.RIGHT),
        createTableCell("Thực nhận", true, "F3F4F6", 12, AlignmentType.RIGHT),
        createTableCell("Trạng thái", true, "F3F4F6", 10, AlignmentType.CENTER),
      ],
    }),
    ...orders.map((o, idx) => {
      const productAmt = Number(o.totalAmount || 0);
      const shipFee = Number(o.shippingFee || 0);
      const isCompleted = o.status === "COMPLETED";
      const isCancelled = o.status === "CANCELLED";
      const platformFee = isCompleted
        ? o.platformFee !== undefined
          ? Number(o.platformFee)
          : Math.round(productAmt * 0.05)
        : 0;
      // Chỉ đơn HOÀN THÀNH mới có doanh thu thực nhận; đơn hủy = 0đ, đơn đang giao/đóng gói = Chờ quyết toán
      const netText = isCompleted
        ? `${(productAmt - platformFee).toLocaleString("vi-VN")}đ`
        : isCancelled
          ? "0đ"
          : "Chờ quyết toán";
      const statusText = statusMap[o.status] || o.status || "Chờ xử lý";

      return new TableRow({
        children: [
          createTableCell(String(idx + 1), false, undefined, 5, AlignmentType.CENTER),
          createTableCell(formatOrderCode(o.id, o.createdAt), false, undefined, 15, AlignmentType.CENTER),
          createTableCell(new Date(o.createdAt).toLocaleDateString("vi-VN"), false, undefined, 11, AlignmentType.CENTER),
          createTableCell(o.customerName || o.user?.fullName || "Khách mua lẻ", false, undefined, 15),
          createTableCell(`${productAmt.toLocaleString("vi-VN")}đ`, false, undefined, 12, AlignmentType.RIGHT),
          createTableCell(`${shipFee.toLocaleString("vi-VN")}đ`, false, undefined, 10, AlignmentType.RIGHT),
          createTableCell(`${platformFee.toLocaleString("vi-VN")}đ`, false, undefined, 10, AlignmentType.RIGHT),
          createTableCell(netText, false, undefined, 12, AlignmentType.RIGHT),
          createTableCell(statusText, false, undefined, 10, AlignmentType.CENTER),
        ],
      });
    }),
  ];

  // Chỉ tổng hợp tài chính từ các đơn HOÀN THÀNH để khớp 100% với Dashboard Người bán
  const completedOrders = orders.filter((o) => o.status === "COMPLETED");
  const totalProduct = completedOrders.reduce((s, o) => s + Number(o.totalAmount || 0), 0);
  const totalShip = completedOrders.reduce((s, o) => s + Number(o.shippingFee || 0), 0);
  const onlineShip = completedOrders
    .filter((o) => o.paymentMethod === "VNPAY" || o.paymentMethod === "MOMO")
    .reduce((s, o) => s + Number(o.shippingFee || 0), 0);
  const codShip = totalShip - onlineShip;
  const totalFee = Math.round(totalProduct * 0.05);
  const totalNet = totalProduct - totalFee;

  const doc = new Document({
    sections: [
      {
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [
              new TextRun({
                text: "BẢNG KÊ ĐỐI SOÁT ĐƠN HÀNG & DOANH THU NÔNG SẢN",
                bold: true,
                size: 28,
                color: "15803D",
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 200 },
            children: [
              new TextRun({
                text: `Gian hàng: ${storeName} — Xuất ngày: ${dateStr}`,
                italics: true,
                size: 20,
              }),
            ],
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: tableRows,
          }),
          new Paragraph({
            spacing: { before: 200 },
            children: [
              new TextRun({ text: `• Tổng số đơn trong kỳ: `, bold: true }),
              new TextRun({ text: `${orders.length} đơn (${completedOrders.length} đơn hoàn thành)` }),
            ],
          }),
          new Paragraph({
            children: [
              new TextRun({ text: `• Tổng tiền sản phẩm (đơn hoàn thành): `, bold: true }),
              new TextRun({ text: `${totalProduct.toLocaleString("vi-VN")} VNĐ` }),
            ],
          }),
          new Paragraph({
            children: [
              new TextRun({
                text: `• Tổng phí vận chuyển GHN (khách trả, không tính vào doanh thu shop): `,
                bold: true,
              }),
              new TextRun({
                text: `${totalShip.toLocaleString("vi-VN")} VNĐ (VNPay - Sàn chuyển GHN: ${onlineShip.toLocaleString("vi-VN")} VNĐ | COD - GHN tự thu: ${codShip.toLocaleString("vi-VN")} VNĐ)`,
              }),
            ],
          }),
          new Paragraph({
            children: [
              new TextRun({ text: `• Phí chiết khấu sàn AgriMarket (5%): `, bold: true }),
              new TextRun({ text: `${totalFee.toLocaleString("vi-VN")} VNĐ` }),
            ],
          }),
          new Paragraph({
            spacing: { after: 300 },
            children: [
              new TextRun({ text: `• DOANH THU THỰC NHẬN VỀ CỬA HÀNG: `, bold: true, color: "15803D" }),
              new TextRun({ text: `${totalNet.toLocaleString("vi-VN")} VNĐ`, bold: true, color: "15803D" }),
            ],
          }),
        ],
      },
    ],
  });

  const timestamp = formatLocalDateStamp(today);
  await saveDocxBlob(doc, `Bang_Ke_Don_Hang_${timestamp}`);
};

// =========================================================================
// 3. DANH MỤC SẢN PHẨM & TỒN KHO (.DOCX)
// =========================================================================
export const exportProductsDocx = async (products: any[], storeName: string) => {
  const today = new Date();
  const dateStr = `Ngày ${today.getDate()} tháng ${today.getMonth() + 1} năm ${today.getFullYear()}`;

  const tableRows = [
    new TableRow({
      children: [
        createTableCell("STT", true, "F3F4F6", 6),
        createTableCell("Tên nông sản", true, "F3F4F6", 26),
        createTableCell("Mã SP", true, "F3F4F6", 16),
        createTableCell("Danh mục", true, "F3F4F6", 16),
        createTableCell("Giá niêm yết", true, "F3F4F6", 14),
        createTableCell("Tồn kho", true, "F3F4F6", 10),
        createTableCell("Trạng thái", true, "F3F4F6", 12),
      ],
    }),
    ...products.map((p, idx) => {
      // Ưu tiên hiển thị trạng thái kiểm duyệt đồng bộ với giao diện Quản lý Sản phẩm
      const statusText =
        p.moderationStatus === "PENDING"
          ? "Chờ duyệt"
          : p.moderationStatus === "REJECTED"
            ? "Bị từ chối"
            : p.isExpired
              ? "Hết hạn SD"
              : p.stock > 0
                ? "Đang bán"
                : "Hết hàng";
      return new TableRow({
        children: [
          createTableCell((idx + 1).toString(), false, undefined, 6, AlignmentType.CENTER),
          createTableCell(p.name, false, undefined, 26),
          createTableCell(formatProductCode(p.name, p.id), false, undefined, 16, AlignmentType.CENTER),
          createTableCell(p.category || "Nông sản", false, undefined, 16),
          createTableCell(`${Number(p.price || 0).toLocaleString("vi-VN")}đ`, false, undefined, 14, AlignmentType.RIGHT),
          createTableCell(`${p.stock} ${p.unit || "kg"}`, false, undefined, 10, AlignmentType.RIGHT),
          createTableCell(statusText, false, undefined, 12, AlignmentType.CENTER),
        ],
      });
    }),
  ];

  const doc = new Document({
    sections: [
      {
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [new TextRun({ text: "BÁO CÁO DANH MỤC SẢN PHẨM & TỒN KHO GIAN HÀNG", bold: true, size: 28, color: "15803D" })],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 200 },
            children: [new TextRun({ text: `Gian hàng: ${storeName} — Cập nhật: ${dateStr}`, italics: true, size: 20 })],
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: tableRows,
          }),
        ],
      },
    ],
  });

  const timestamp = formatLocalDateStamp(today);
  await saveDocxBlob(doc, `Danh_Muc_San_Pham_${timestamp}`);
};

// Định dạng ngày địa phương YYYY-MM-DD cho tên file tải về (tránh lệch 1 ngày so với UTC)
function formatLocalDateStamp(date: Date): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

// Hàm trợ giúp tạo ô bảng đẹp
function createTableCell(
  text: string,
  isHeader = false,
  bgColor?: string,
  widthPercent?: number,
  alignment: any = AlignmentType.LEFT
) {
  return new TableCell({
    width: widthPercent ? { size: widthPercent, type: WidthType.PERCENTAGE } : undefined,
    shading: bgColor ? { fill: bgColor } : undefined,
    children: [
      new Paragraph({
        alignment,
        children: [
          new TextRun({
            text,
            bold: isHeader,
            size: isHeader ? 20 : 18,
          }),
        ],
      }),
    ],
  });
}