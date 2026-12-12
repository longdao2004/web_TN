// Tiện ích lưu & tách mã khu vực GHN của từng Cửa hàng trong cột stores.address
// (Không cần thêm cột mới vào Database schema.prisma)

export interface StoreShippingRegion {
  provinceId: number;
  districtId: number;
  wardCode: string;
  streetDetail: string;
}

const STORE_REGION_MARKER = ' || [GHN_STORE_REGION]:';

/**
 * Tách địa chỉ hiển thị sạch và mã khu vực GHN từ chuỗi lưu trong DB.
 */
export function parseStoreAddress(rawAddress?: string | null): {
  address: string | null;
  shippingRegion: StoreShippingRegion | null;
} {
  const raw = (rawAddress || '').trim();
  const idx = raw.indexOf(STORE_REGION_MARKER);

  // Địa chỉ cũ chưa gắn mã vùng GHN
  if (idx === -1) {
    return {
      address: rawAddress ?? null,
      shippingRegion: null,
    };
  }

  const cleanAddress = raw.slice(0, idx).trim();
  const meta = raw.slice(idx + STORE_REGION_MARKER.length);
  const [pIdStr, dIdStr, wardCode, ...streetParts] = meta.split('|');

  const provinceId = Number(pIdStr);
  const districtId = Number(dIdStr);
  const cleanWardCode = (wardCode || '').trim();
  const streetDetail = streetParts.join('|').trim();

  if (provinceId && districtId && cleanWardCode) {
    return {
      address: cleanAddress,
      shippingRegion: {
        provinceId,
        districtId,
        wardCode: cleanWardCode,
        streetDetail,
      },
    };
  }

  return { address: cleanAddress, shippingRegion: null };
}

/**
 * Ghép địa chỉ hiển thị và mã khu vực GHN thành 1 chuỗi để lưu vào stores.address.
 */
export function buildStoreAddress(
  address: string,
  region?: Partial<StoreShippingRegion> | null,
): string {
  const cleanAddress = parseStoreAddress(address).address || '';
  if (region?.provinceId && region?.districtId && region?.wardCode) {
    const cleanStreet = (region.streetDetail || '').replace(/\|/g, ' ').trim();
    return `${cleanAddress}${STORE_REGION_MARKER}${Number(region.provinceId)}|${Number(region.districtId)}|${region.wardCode.trim()}|${cleanStreet}`;
  }
  return cleanAddress;
}

/**
 * Chuẩn hóa object Store trước khi trả về Frontend:
 * - Giữ trường `address` là địa chỉ sạch (không lộ mã ẩn)
 * - Trả thêm trường `shippingRegion` để Frontend dùng khi cần
 */
export function formatStoreWithRegion<T extends { address?: string | null }>(
  store: T,
) {
  const parsed = parseStoreAddress(store?.address);
  return {
    ...store,
    address: parsed.address,
    shippingRegion: parsed.shippingRegion,
  };
}
