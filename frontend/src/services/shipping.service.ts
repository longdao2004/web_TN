const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

export interface GhnProvince {
  provinceId: number;
  provinceName: string;
}

export interface GhnDistrict {
  districtId: number;
  districtName: string;
}

export interface GhnWard {
  wardCode: string;
  wardName: string;
}

export interface ShippingFeeResult {
  standardFee: number;
  coldFee: number;
  expressFee: number;
  expectedDeliveryDate: string | null;
  source: "GHN_SANDBOX" | "FALLBACK";
  originLabel?: string; // Địa chỉ kho gửi của cửa hàng dùng để tính phí
}

export const shippingService = {
  getProvinces: async (): Promise<GhnProvince[]> => {
    const res = await fetch(`${API_URL}/shipping/provinces`);
    if (!res.ok) return [];
    return res.json();
  },

  getDistricts: async (provinceId: number): Promise<GhnDistrict[]> => {
    const res = await fetch(
      `${API_URL}/shipping/districts?provinceId=${provinceId}`,
    );
    if (!res.ok) return [];
    return res.json();
  },

  getWards: async (districtId: number): Promise<GhnWard[]> => {
    const res = await fetch(
      `${API_URL}/shipping/wards?districtId=${districtId}`,
    );
    if (!res.ok) return [];
    return res.json();
  },

  calculateFee: async (payload: {
    storeId?: string;
    toDistrictId: number;
    toWardCode: string;
    weight?: number;
    insuranceValue?: number;
  }): Promise<ShippingFeeResult> => {
    const res = await fetch(`${API_URL}/shipping/calculate-fee`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      return {
        standardFee: 25000,
        coldFee: 40000,
        expressFee: 50000,
        expectedDeliveryDate: null,
        source: "FALLBACK",
      };
    }
    return res.json();
  },
};