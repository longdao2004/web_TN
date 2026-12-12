// Tiện ích đóng gói & bóc tách metadata Chứng nhận trong cột certificates.name
// (Không cần thêm cột mới vào Database schema.prisma)
// Hỗ trợ: Cơ quan cấp (ISSUER), Ngày hết hạn (EXP), Trạng thái duyệt (STATUS), Lý do từ chối (REASON)

export type CertificateModerationStatus = 'APPROVED' | 'PENDING' | 'REJECTED';

const ISSUER_MARKER = ' || [ISSUER]:';
const EXP_MARKER = ' || [EXP]:';
const STATUS_MARKER = ' || [STATUS]:';
const REASON_MARKER = ' || [REASON]:';

/**
 * Loại bỏ toàn bộ metadata ẩn, chỉ lấy tên chứng nhận gốc (VD: "VietGAP").
 */
export function stripCertificateMeta(rawName: string): string {
  if (!rawName) return '';
  return rawName
    .split(ISSUER_MARKER)[0]
    .split(EXP_MARKER)[0]
    .split(STATUS_MARKER)[0]
    .split(REASON_MARKER)[0]
    .trim();
}

/**
 * Đóng gói tên chứng nhận + cơ quan cấp + ngày hết hạn + trạng thái duyệt + lý do từ chối.
 */
export function packCertificateName(
  name: string,
  issuer?: string | null,
  expiryDate?: string | null,
  status: CertificateModerationStatus = 'APPROVED',
  rejectReason?: string | null,
): string {
  const cleanName = stripCertificateMeta(name);
  let packed = cleanName;

  const cleanIssuer = issuer?.trim();
  if (cleanIssuer) {
    packed += `${ISSUER_MARKER}${cleanIssuer}`;
  }

  const cleanExp = expiryDate?.trim();
  if (cleanExp) {
    packed += `${EXP_MARKER}${cleanExp}`;
  }

  packed += `${STATUS_MARKER}${status}`;

  const cleanReason = rejectReason?.trim();
  if (status === 'REJECTED' && cleanReason) {
    packed += `${REASON_MARKER}${cleanReason}`;
  }

  return packed;
}

/**
 * Bóc tách dữ liệu chứng nhận trước khi trả về Frontend:
 * - Chứng nhận cũ (chưa có cờ STATUS) mặc định coi là APPROVED để không ảnh hưởng dữ liệu cũ.
 */
export function parseCertificate<T extends { name: string; imageUrl?: string }>(
  cert: T,
): T & {
  issuer: string | null;
  expiryDate: string | null;
  moderationStatus: CertificateModerationStatus;
  rejectReason: string | null;
} {
  const raw = cert?.name || '';
  const segments = raw.split(' || ');
  const baseName = (segments[0] || '').trim();

  let issuer: string | null = null;
  let expiryDate: string | null = null;
  let moderationStatus: CertificateModerationStatus = 'APPROVED';
  let rejectReason: string | null = null;

  for (const seg of segments.slice(1)) {
    if (seg.startsWith('[ISSUER]:')) {
      issuer = seg.slice('[ISSUER]:'.length).trim() || null;
    } else if (seg.startsWith('[EXP]:')) {
      expiryDate = seg.slice('[EXP]:'.length).trim() || null;
    } else if (seg.startsWith('[STATUS]:')) {
      const val = seg.slice('[STATUS]:'.length).trim();
      if (val === 'PENDING' || val === 'APPROVED' || val === 'REJECTED') {
        moderationStatus = val;
      }
    } else if (seg.startsWith('[REASON]:')) {
      rejectReason = seg.slice('[REASON]:'.length).trim() || null;
    }
  }

  // Loại bỏ ảnh hoa mẫu mặc định cũ của Cloudinary -> trả về rỗng để giao diện để trống
  const rawImageUrl = cert?.imageUrl || '';
  const isLegacyPlaceholder =
    rawImageUrl.includes('res.cloudinary.com/demo/') ||
    rawImageUrl.endsWith('/sample.jpg');

  return {
    ...cert,
    name: baseName,
    ...(cert?.imageUrl !== undefined
      ? { imageUrl: isLegacyPlaceholder ? '' : rawImageUrl }
      : {}),
    issuer,
    expiryDate,
    moderationStatus,
    rejectReason: moderationStatus === 'REJECTED' ? rejectReason : null,
  };
}

/**
 * Kiểm tra xem chứng nhận đã hết hiệu lực hay chưa.
 * - Nếu chứng nhận cũ không có expiryDate thì coi như chưa hết hạn.
 * - Nếu có expiryDate hợp lệ và <= thời điểm hiện tại thì trả về true (đã hết hạn).
 */
export function isCertificateExpired(expiryDate?: string | null): boolean {
  if (!expiryDate?.trim()) return false;
  const expTime = new Date(expiryDate).getTime();
  if (Number.isNaN(expTime)) return false;
  return expTime <= Date.now();
}

/**
 * Kiểm tra chứng nhận có đủ điều kiện hiển thị ra phía Người mua hay không:
 * 1. Đã được Admin phê duyệt (APPROVED)
 * 2. Có cơ quan cấp rõ ràng (issuer)
 * 3. Có ngày hết hạn và vẫn còn hiệu lực (> thời điểm hiện tại)
 * 4. Có ảnh giấy chứng nhận thật (ảnh mẫu cũ của Cloudinary đã bị lọc thành rỗng ở parseCertificate)
 */
export function isCertificateVisibleToBuyer(cert: {
  moderationStatus?: CertificateModerationStatus;
  issuer?: string | null;
  expiryDate?: string | null;
  imageUrl?: string | null;
}): boolean {
  if (cert.moderationStatus !== 'APPROVED') return false;
  if (!cert.issuer?.trim()) return false;
  if (!cert.expiryDate?.trim() || isCertificateExpired(cert.expiryDate)) {
    return false;
  }
  if (!cert.imageUrl?.trim()) return false;
  return true;
}