// Tiện ích quản lý trạng thái kiểm duyệt sản phẩm mà không cần thêm cột vào schema.prisma
// Quy ước trạng thái:
// - isActive = true                         -> APPROVED (Đã duyệt, đang hiển thị cho người mua)
// - isActive = false & không có lý do       -> PENDING  (Chờ Admin kiểm duyệt)
// - isActive = false & có [MOD_REJECT]:...  -> REJECTED (Bị từ chối, kèm lý do để người bán sửa lại)

export type ProductModerationStatus = 'APPROVED' | 'PENDING' | 'REJECTED';

const MOD_REJECT_MARKER = ' || [MOD_REJECT]:';

/**
 * Loại bỏ cờ lý do từ chối ẩn khỏi mô tả sản phẩm để hiển thị sạch ra giao diện.
 */
export function stripProductModerationMeta(rawDescription?: string | null): string {
  if (!rawDescription) return '';
  const idx = rawDescription.indexOf(MOD_REJECT_MARKER);
  return idx === -1 ? rawDescription : rawDescription.slice(0, idx).trim();
}

/**
 * Gắn lý do từ chối của Admin vào cuối chuỗi description để lưu trong Database.
 */
export function packProductRejectReason(
  rawDescription: string | null | undefined,
  reason: string,
): string {
  const cleanDesc = stripProductModerationMeta(rawDescription);
  const cleanReason = reason.trim();
  return `${cleanDesc}${MOD_REJECT_MARKER}${cleanReason}`;
}

/**
 * Chuẩn hóa object Product trước khi trả về Frontend:
 * - Tách sạch `description`
 * - Bổ sung `moderationStatus` ('APPROVED' | 'PENDING' | 'REJECTED') và `rejectReason`
 */
export function formatProductModeration<
  T extends { isActive?: boolean; description?: string | null },
>(product: T): T & {
  moderationStatus: ProductModerationStatus;
  rejectReason: string | null;
} {
  const rawDesc = product?.description || '';
  const idx = rawDesc.indexOf(MOD_REJECT_MARKER);
  const cleanDesc = idx === -1 ? rawDesc : rawDesc.slice(0, idx).trim();
  const rejectReason =
    idx === -1 ? null : rawDesc.slice(idx + MOD_REJECT_MARKER.length).trim() || null;

  let moderationStatus: ProductModerationStatus = 'APPROVED';
  if (!product?.isActive) {
    moderationStatus = rejectReason ? 'REJECTED' : 'PENDING';
  }

  return {
    ...product,
    description: cleanDesc,
    moderationStatus,
    rejectReason: moderationStatus === 'REJECTED' ? rejectReason : null,
  };
}
