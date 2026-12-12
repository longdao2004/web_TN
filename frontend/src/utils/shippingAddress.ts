import { shippingService, GhnProvince } from "@/services/shipping.service";

export interface SavedShippingRegion {
  provinceId: number;
  provinceName: string;
  districtId: number;
  districtName: string;
  wardCode: string;
  wardName: string;
  streetDetail: string;
}

const storageKey = (userId: string) => `agrimarket_shipping_region_${userId}`;

export function loadSavedShippingRegion(
  userId?: string | null,
): SavedShippingRegion | null {
  if (!userId || typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(storageKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.provinceId && parsed?.districtId && parsed?.wardCode) {
      return parsed as SavedShippingRegion;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveShippingRegion(
  userId: string | undefined | null,
  data: SavedShippingRegion,
) {
  if (!userId || typeof window === "undefined") return;
  try {
    localStorage.setItem(storageKey(userId), JSON.stringify(data));
  } catch {
    // Bỏ qua nếu trình duyệt chặn localStorage
  }
}

function normalizeText(str: string): string {
  return (str || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/\b(tinh|thanh pho|tp\.?|quan|huyen|thi xa|phuong|xa|thi tran)\b/g, "")
    .replace(/[^a-z0-9]/g, "")
    .trim();
}

const LEGACY_PROVINCE_ALIASES: Record<string, string> = {
  hatay: "hanoi",
  hcm: "hochiminh",
  tphcm: "hochiminh",
  saigon: "hochiminh",
};

/**
 * Tự động dò khớp Tỉnh / Quận / Phường GHN từ chuỗi địa chỉ cũ của tài khoản
 * (VD: "Số nhà 55..., Ba Đình, Hà Nội" -> Hà Nội / Quận Ba Đình; "Thành phố Hà Tây" -> Hà Nội).
 */
export async function inferRegionFromLegacyAddress(
  legacyAddress: string | null | undefined,
  provinces: GhnProvince[],
): Promise<{
  provinceId?: number;
  districtId?: number;
  wardCode?: string;
} | null> {
  if (!legacyAddress?.trim() || !provinces.length) return null;

  const parts = legacyAddress
    .split(",")
    .map((p) => normalizeText(p))
    .filter(Boolean);
  if (!parts.length) return null;

  const expandedParts = parts.map((p) => LEGACY_PROVINCE_ALIASES[p] || p);

  // 1. Dò Tỉnh / Thành phố (ưu tiên khớp từ cuối chuỗi địa chỉ)
  const reversedParts = [...expandedParts].reverse();
  let matchedProvince: GhnProvince | undefined;
  for (const part of reversedParts) {
    matchedProvince = provinces.find((p) => {
      const normP = normalizeText(p.provinceName);
      return normP && (normP === part || part.includes(normP) || normP.includes(part));
    });
    if (matchedProvince) break;
  }

  if (!matchedProvince) return null;

  const result: { provinceId?: number; districtId?: number; wardCode?: string } = {
    provinceId: matchedProvince.provinceId,
  };

  // 2. Dò Quận / Huyện
  try {
    const districts = await shippingService.getDistricts(matchedProvince.provinceId);
    let matchedDistrict = undefined as (typeof districts)[number] | undefined;
    for (const part of reversedParts) {
      matchedDistrict = districts.find((d) => {
        const normD = normalizeText(d.districtName);
        return normD && normD.length >= 3 && (normD === part || part.includes(normD) || normD.includes(part));
      });
      if (matchedDistrict) break;
    }

    if (matchedDistrict) {
      result.districtId = matchedDistrict.districtId;

      // 3. Dò Phường / Xã
      const wards = await shippingService.getWards(matchedDistrict.districtId);
      let matchedWard = undefined as (typeof wards)[number] | undefined;
      for (const part of reversedParts) {
        matchedWard = wards.find((w) => {
          const normW = normalizeText(w.wardName);
          return normW && normW.length >= 3 && (normW === part || part.includes(normW) || normW.includes(part));
        });
        if (matchedWard) break;
      }

      if (matchedWard) {
        result.wardCode = matchedWard.wardCode;
      }
    }
  } catch {
    // Giữ kết quả Tỉnh đã khớp nếu lỗi gọi API
  }

  return result;
}

/**
 * Ghép địa chỉ chi tiết + Phường/Xã + Quận/Huyện + Tỉnh/TP mà KHÔNG bị lặp chữ
 * (VD: nếu ô chi tiết đã có sẵn "Ba Đình, Hà Nội" từ hồ sơ cũ thì tự loại phần trùng trước khi ghép).
 */
export function composeFullAddress(
  detail: string,
  wardName?: string,
  districtName?: string,
  provinceName?: string,
): string {
  const cleanDetail = (detail || "").trim();
  const areaNames = [wardName, districtName, provinceName].filter(
    (v): v is string => Boolean(v && v.trim()),
  );

  if (areaNames.length === 0) return cleanDetail;

  const areaNormalized = areaNames.map(normalizeText).filter(Boolean);

  // Lọc bỏ các đoạn cuối trùng tên phường/quận/tỉnh trong chuỗi detail cũ
  const detailParts = cleanDetail
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean)
    .filter((part) => {
      const norm = normalizeText(part);
      return !areaNormalized.some((a) => a && (norm === a || a.includes(norm) || norm.includes(a)));
    });

  const base = detailParts.join(", ");
  return base ? `${base}, ${areaNames.join(", ")}` : areaNames.join(", ");
}
