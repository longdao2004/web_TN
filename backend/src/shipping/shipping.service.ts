import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { CalculateFeeDto } from './dto/calculate-fee.dto';
import { parseStoreAddress } from './store-region.helper';

export interface ShippingFeeResponse {
  standardFee: number;
  coldFee: number;
  expressFee: number;
  expectedDeliveryDate: string | null;
  source: 'GHN_SANDBOX' | 'FALLBACK';
  originLabel?: string; // Hiển thị cho người mua biết đơn đang tính cước từ khu vực nào
}

@Injectable()
export class ShippingService {
  private readonly logger = new Logger(ShippingService.name);
  private provincesCache: any[] | null = null;
  private districtsCache = new Map<number, any[]>();
  private wardsCache = new Map<number, any[]>();
  // Cache tên địa chỉ chuẩn GHN theo từng cặp (districtId|wardCode) của mỗi cửa hàng
  private fromLocationCache = new Map<
    string,
    {
      provinceName: string;
      districtId: number;
      districtName: string;
      wardCode: string;
      wardName: string;
    }
  >();

  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  private getConfig() {
    const baseUrl =
      this.configService.get<string>('GHN_API_URL') ||
      'https://dev-online-gateway.ghn.vn/shiip/public-api';
    const token = this.configService.get<string>('GHN_TOKEN') || '';
    const shopId = Number(this.configService.get<string>('GHN_SHOP_ID') || 0);
    const fromDistrictId = Number(
      this.configService.get<string>('GHN_FROM_DISTRICT_ID') || 1485,
    );
    const fromWardCode =
      this.configService.get<string>('GHN_FROM_WARD_CODE') || '1A0607';

    return { baseUrl, token, shopId, fromDistrictId, fromWardCode };
  }

  private getFallbackFees(): ShippingFeeResponse {
    return {
      standardFee: 25000,
      coldFee: 40000,
      expressFee: 50000,
      expectedDeliveryDate: null,
      source: 'FALLBACK',
    };
  }

  // 1. Lấy danh sách Tỉnh / Thành phố từ GHN Sandbox
  async getProvinces() {
    if (this.provincesCache) return this.provincesCache;

    const { baseUrl, token } = this.getConfig();
    if (!token) return [];

    try {
      const res = await fetch(`${baseUrl}/master-data/province`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          Token: token,
        },
        signal: AbortSignal.timeout(8000),
      });
      const json: any = await res.json();
      if (json?.code === 200 && Array.isArray(json.data)) {
        const cleaned = json.data
          .filter((p: any) => p.ProvinceID && p.ProvinceName)
          .map((p: any) => ({
            provinceId: p.ProvinceID,
            provinceName: p.ProvinceName,
          }))
          .sort((a: any, b: any) =>
            a.provinceName.localeCompare(b.provinceName, 'vi'),
          );
        this.provincesCache = cleaned;
        return cleaned;
      }
      return [];
    } catch (error: any) {
      this.logger.warn(`Không tải được danh sách tỉnh từ GHN: ${error?.message}`);
      return [];
    }
  }

  // 2. Lấy danh sách Quận / Huyện theo provinceId
  async getDistricts(provinceId: number) {
    if (!provinceId) return [];
    if (this.districtsCache.has(provinceId)) {
      return this.districtsCache.get(provinceId)!;
    }

    const { baseUrl, token } = this.getConfig();
    if (!token) return [];

    try {
      const res = await fetch(`${baseUrl}/master-data/district`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Token: token,
        },
        body: JSON.stringify({ province_id: Number(provinceId) }),
        signal: AbortSignal.timeout(8000),
      });
      const json: any = await res.json();
      if (json?.code === 200 && Array.isArray(json.data)) {
        const cleaned = json.data
          .filter((d: any) => d.DistrictID && d.DistrictName)
          .map((d: any) => ({
            districtId: d.DistrictID,
            districtName: d.DistrictName,
          }))
          .sort((a: any, b: any) =>
            a.districtName.localeCompare(b.districtName, 'vi'),
          );
        this.districtsCache.set(provinceId, cleaned);
        return cleaned;
      }
      return [];
    } catch (error: any) {
      this.logger.warn(`Không tải được quận/huyện từ GHN: ${error?.message}`);
      return [];
    }
  }

  // 3. Lấy danh sách Phường / Xã theo districtId
  async getWards(districtId: number) {
    if (!districtId) return [];
    if (this.wardsCache.has(districtId)) {
      return this.wardsCache.get(districtId)!;
    }

    const { baseUrl, token } = this.getConfig();
    if (!token) return [];

    try {
      const res = await fetch(`${baseUrl}/master-data/ward`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Token: token,
        },
        body: JSON.stringify({ district_id: Number(districtId) }),
        signal: AbortSignal.timeout(8000),
      });
      const json: any = await res.json();
      if (json?.code === 200 && Array.isArray(json.data)) {
        const cleaned = json.data
          .filter((w: any) => w.WardCode && w.WardName)
          .map((w: any) => ({
            wardCode: w.WardCode,
            wardName: w.WardName,
          }))
          .sort((a: any, b: any) => a.wardName.localeCompare(b.wardName, 'vi'));
        this.wardsCache.set(districtId, cleaned);
        return cleaned;
      }
      return [];
    } catch (error: any) {
      this.logger.warn(`Không tải được phường/xã từ GHN: ${error?.message}`);
      return [];
    }
  }

  // Lấy mã Quận/Phường gửi hàng của chính Cửa hàng (nếu shop đã cấu hình), không thì dùng kho mặc định .env
  private async resolveStoreOrigin(
    storeId?: string,
  ): Promise<{
    fromDistrictId: number;
    fromWardCode: string;
    originLabel: string;
  }> {
    const { fromDistrictId, fromWardCode } = this.getConfig();
    const fallback = {
      fromDistrictId,
      fromWardCode,
      originLabel: 'Kho trung tâm Hà Nội',
    };

    if (!storeId) return fallback;

    try {
      const store = await this.prisma.store.findUnique({
        where: { id: storeId },
        select: { name: true, address: true },
      });
      if (!store?.address) return fallback;

      const parsed = parseStoreAddress(store.address);
      if (parsed.shippingRegion) {
        return {
          fromDistrictId: parsed.shippingRegion.districtId,
          fromWardCode: parsed.shippingRegion.wardCode,
          originLabel: parsed.address || store.name,
        };
      }
    } catch (error: any) {
      this.logger.warn(`Không đọc được địa chỉ kho cửa hàng ${storeId}: ${error?.message}`);
    }

    return fallback;
  }

  // 4. Tính phí vận chuyển & ngày giao dự kiến từ GHN Sandbox (theo địa chỉ từng Cửa hàng -> Người mua)
  async calculateFee(dto: CalculateFeeDto): Promise<ShippingFeeResponse> {
    const { baseUrl, token, shopId } = this.getConfig();

    if (!token || !shopId) {
      return this.getFallbackFees();
    }

    // Xác định điểm gửi hàng: ưu tiên địa chỉ kho của đúng Cửa hàng bán sản phẩm
    const { fromDistrictId, fromWardCode, originLabel } =
      await this.resolveStoreOrigin(dto.storeId);

    const headers = {
      'Content-Type': 'application/json',
      Token: token,
      ShopId: String(shopId),
    };

    try {
      // Bước 1: Lấy gói dịch vụ khả dụng giữa quận gửi & quận nhận
      let serviceId: number | undefined;
      let serviceTypeId = 2; // Mặc định: Hàng nhẹ tiêu chuẩn

      const serviceRes = await fetch(
        `${baseUrl}/v2/shipping-order/available-services`,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({
            shop_id: shopId,
            from_district: fromDistrictId,
            to_district: Number(dto.toDistrictId),
          }),
          signal: AbortSignal.timeout(8000),
        },
      );
      const serviceJson: any = await serviceRes.json();
      if (
        serviceJson?.code === 200 &&
        Array.isArray(serviceJson.data) &&
        serviceJson.data.length > 0
      ) {
        serviceId = serviceJson.data[0].service_id;
        serviceTypeId = serviceJson.data[0].service_type_id || 2;
      }

      // Bước 2: Gọi song song API tính phí ship & API thời gian giao dự kiến
      const feePayload: Record<string, any> = {
        from_district_id: fromDistrictId,
        from_ward_code: fromWardCode,
        to_district_id: Number(dto.toDistrictId),
        to_ward_code: dto.toWardCode,
        weight: dto.weight || 1000,
        height: 15,
        length: 20,
        width: 20,
        insurance_value: Math.min(Math.round(dto.insuranceValue || 0), 5000000),
        service_type_id: serviceTypeId,
      };
      if (serviceId) feePayload.service_id = serviceId;

      const leadtimePayload: Record<string, any> = {
        from_district_id: fromDistrictId,
        from_ward_code: fromWardCode,
        to_district_id: Number(dto.toDistrictId),
        to_ward_code: dto.toWardCode,
        service_id: serviceId || 53320,
      };

      const [feeRes, leadRes] = await Promise.all([
        fetch(`${baseUrl}/v2/shipping-order/fee`, {
          method: 'POST',
          headers,
          body: JSON.stringify(feePayload),
          signal: AbortSignal.timeout(8000),
        }),
        fetch(`${baseUrl}/v2/shipping-order/leadtime`, {
          method: 'POST',
          headers,
          body: JSON.stringify(leadtimePayload),
          signal: AbortSignal.timeout(8000),
        }).catch(() => null),
      ]);

      const feeJson: any = await feeRes.json();
      if (feeJson?.code !== 200 || !feeJson?.data?.total) {
        this.logger.warn(
          `GHN trả về lỗi tính phí: ${feeJson?.message || 'Unknown'}`,
        );
        return this.getFallbackFees();
      }

      // Làm tròn phí về hàng nghìn cho đẹp mắt (VD: 22001 -> 22000)
      const standardFee = Math.round(Number(feeJson.data.total) / 1000) * 1000;
      const coldFee = standardFee + 15000; // Phụ phí xe lạnh Cold Chain
      const expressFee = standardFee + 25000; // Phụ phí hỏa tốc & đá gel

      let expectedDeliveryDate: string | null = null;
      if (leadRes) {
        const leadJson: any = await leadRes.json().catch(() => null);
        if (leadJson?.code === 200 && leadJson?.data?.leadtime) {
          expectedDeliveryDate = new Date(
            Number(leadJson.data.leadtime) * 1000,
          ).toISOString();
        }
      }

      return {
        standardFee,
        coldFee,
        expressFee,
        expectedDeliveryDate,
        source: 'GHN_SANDBOX',
        originLabel,
      };
    } catch (error: any) {
      this.logger.warn(`Lỗi kết nối GHN Sandbox: ${error?.message}`);
      return this.getFallbackFees();
    }
  }

  // Tra cứu chính xác tên Tỉnh / Quận / Phường của kho gửi từ Master Data GHN
  private async resolveFromLocation(
    baseUrl: string,
    token: string,
    fromDistrictId: number,
    fromWardCode: string,
  ) {
    const cacheKey = `${fromDistrictId}|${fromWardCode}`;
    const cached = this.fromLocationCache.get(cacheKey);
    if (cached) return cached;

    let provinceName = 'Hà Nội';
    let districtId = fromDistrictId;
    let districtName = 'Quận Nam Từ Liêm';
    let wardCode = fromWardCode;
    let wardName = 'Phường Mỹ Đình 1';

    try {
      const distRes = await fetch(`${baseUrl}/master-data/district`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Token: token,
        },
        body: JSON.stringify({}),
        signal: AbortSignal.timeout(8000),
      });
      const distJson: any = await distRes.json();
      if (distJson?.code === 200 && Array.isArray(distJson.data)) {
        const matchedDist =
          distJson.data.find(
            (d: any) => Number(d.DistrictID) === Number(fromDistrictId),
          ) ||
          distJson.data.find((d: any) => Number(d.ProvinceID) === 201) ||
          distJson.data[0];

        if (matchedDist) {
          districtId = Number(matchedDist.DistrictID);
          districtName = matchedDist.DistrictName;

          const provinces = await this.getProvinces();
          const matchedProv = provinces.find(
            (p: any) => Number(p.provinceId) === Number(matchedDist.ProvinceID),
          );
          if (matchedProv?.provinceName) {
            provinceName = matchedProv.provinceName;
          }
        }
      }

      const wards = await this.getWards(districtId);
      if (wards.length > 0) {
        const matchedWard =
          wards.find((w: any) => String(w.wardCode) === String(fromWardCode)) ||
          wards[0];
        if (matchedWard) {
          wardCode = String(matchedWard.wardCode);
          wardName = matchedWard.wardName;
        }
      }

      const resolved = {
        provinceName,
        districtId,
        districtName,
        wardCode,
        wardName,
      };
      this.fromLocationCache.set(cacheKey, resolved);
      this.logger.log(
        `Đã đồng bộ địa chỉ kho gửi GHN: ${wardName} (${wardCode}), ${districtName} (${districtId}), ${provinceName}`,
      );
    } catch (error: any) {
      this.logger.warn(
        `Không tra cứu được tên địa chỉ kho gửi GHN: ${error?.message}`,
      );
    }

    return { provinceName, districtId, districtName, wardCode, wardName };
  }

  // 5. Tạo vận đơn thật trên GHN Sandbox khi Người bán bấm "Giao hàng ngay"
  async createGhnOrder(params: {
    fromName?: string | null;
    fromPhone?: string | null;
    fromAddress?: string | null;
    fromDistrictId?: number | null;
    fromWardCode?: string | null;
    toName: string;
    toPhone: string;
    toAddress: string;
    toDistrictId?: number | null;
    toWardCode?: string | null;
    codAmount: number;
    weight: number;
    items: Array<{ name: string; quantity: number; price: number }>;
    clientOrderCode?: string;
  }): Promise<{ orderCode: string; expectedDeliveryTime: string | null } | null> {
    const {
      baseUrl,
      token,
      shopId,
      fromDistrictId: defaultFromDistrictId,
      fromWardCode: defaultFromWardCode,
    } = this.getConfig();

    if (!token || !shopId) {
      return null;
    }

    // Ưu tiên kho gửi của đúng Cửa hàng bán đơn này, nếu shop chưa cài đặt thì dùng kho mặc định
    const targetFromDistrictId =
      Number(params.fromDistrictId) || defaultFromDistrictId;
    const targetFromWardCode = params.fromWardCode || defaultFromWardCode;

    const fromLoc = await this.resolveFromLocation(
      baseUrl,
      token,
      targetFromDistrictId,
      targetFromWardCode,
    );

    // Chuẩn hóa số điện thoại người gửi & người nhận theo định dạng GHN (10 số bắt đầu bằng 0)
    const rawFromPhone = (params.fromPhone || '').replace(/\D/g, '');
    const validFromPhone = /^0\d{9}$/.test(rawFromPhone)
      ? rawFromPhone
      : '0987654321';

    const rawPhone = (params.toPhone || '').replace(/\D/g, '');
    const validPhone = /^0\d{9}$/.test(rawPhone) ? rawPhone : '0987654321';

    const toDistrictId = Number(params.toDistrictId) || fromLoc.districtId;
    const toWardCode = params.toWardCode || fromLoc.wardCode;

    const headers = {
      'Content-Type': 'application/json',
      Token: token,
      ShopId: String(shopId),
    };

    // Lấy gói dịch vụ phù hợp cho tuyến từ kho gửi đến quận nhận
    let serviceId: number | undefined;
    let serviceTypeId = 2;
    try {
      const serviceRes = await fetch(
        `${baseUrl}/v2/shipping-order/available-services`,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({
            shop_id: shopId,
            from_district: fromLoc.districtId,
            to_district: toDistrictId,
          }),
          signal: AbortSignal.timeout(8000),
        },
      );
      const serviceJson: any = await serviceRes.json();
      if (
        serviceJson?.code === 200 &&
        Array.isArray(serviceJson.data) &&
        serviceJson.data.length > 0
      ) {
        serviceId = serviceJson.data[0].service_id;
        serviceTypeId = serviceJson.data[0].service_type_id || 2;
      }
    } catch {
      // Giữ mặc định service_type_id = 2
    }

    const fromAddress = (
      params.fromAddress?.trim() ||
      `Số 10 Xuân Thủy, ${fromLoc.wardName}, ${fromLoc.districtName}, ${fromLoc.provinceName}`
    ).slice(0, 200);

    const payload: Record<string, any> = {
      // Tổng tiền cod_amount của đơn COD đã bao gồm cả phí vận chuyển (shippingFee), còn đơn VNPay đã thanh toán trước.
      // Do đó luôn đặt payment_type_id = 1 (Người gửi/Sàn thanh toán cước GHN) để shipper KHÔNG thu trùng 2 lần phí ship của khách.
      payment_type_id: 1,
      note: 'Nông sản tươi sạch AgriMarket - Giao hàng cẩn thận',
      required_note: 'CHOXEMHANGKHONGTHU',
      client_order_code: params.clientOrderCode
        ? `${params.clientOrderCode}-${Date.now().toString().slice(-4)}`
        : '',
      from_name: (params.fromName || 'AgriMarket - Kho Nông Sản Sạch').slice(
        0,
        100,
      ),
      from_phone: validFromPhone,
      from_address: fromAddress,
      from_ward_name: fromLoc.wardName,
      from_district_name: fromLoc.districtName,
      from_province_name: fromLoc.provinceName,
      from_ward_code: fromLoc.wardCode,
      from_district_id: fromLoc.districtId,
      return_phone: validFromPhone,
      return_address: fromAddress,
      return_district_id: fromLoc.districtId,
      return_ward_code: fromLoc.wardCode,
      to_name: (params.toName || 'Khách hàng AgriMarket').slice(0, 100),
      to_phone: validPhone,
      to_address: (params.toAddress || 'Hà Nội').slice(0, 200),
      to_ward_code: toWardCode,
      to_district_id: toDistrictId,
      cod_amount: Math.min(Math.max(0, Math.round(params.codAmount)), 50000000),
      content: 'Nông sản sạch AgriMarket',
      weight: Math.min(Math.max(500, Math.round(params.weight)), 30000),
      length: 20,
      width: 20,
      height: 15,
      service_type_id: serviceTypeId,
      items: (params.items || []).map((it) => ({
        name: (it.name || 'Nông sản').slice(0, 100),
        quantity: Math.max(1, Number(it.quantity) || 1),
        price: Math.max(0, Math.round(Number(it.price) || 0)),
        weight: 500,
      })),
    };
    if (serviceId) payload.service_id = serviceId;

    try {
      const res = await fetch(`${baseUrl}/v2/shipping-order/create`, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(10000),
      });

      const json: any = await res.json();
      if (json?.code === 200 && json?.data?.order_code) {
        this.logger.log(
          `Đã tạo vận đơn GHN Sandbox thành công: ${json.data.order_code}`,
        );
        return {
          orderCode: String(json.data.order_code),
          expectedDeliveryTime: json.data.expected_delivery_time || null,
        };
      }

      this.logger.warn(
        `GHN Sandbox từ chối tạo vận đơn: ${json?.message || ''} | chi tiết: ${JSON.stringify(json)}`,
      );
      return null;
    } catch (error: any) {
      this.logger.warn(`Lỗi tạo vận đơn GHN Sandbox: ${error?.message}`);
      return null;
    }
  }

  // 6. Hủy vận đơn trên GHN Sandbox khi Admin can thiệp hủy đơn đang giao
  async cancelGhnOrder(orderCode: string): Promise<boolean> {
    const { baseUrl, token, shopId } = this.getConfig();
    if (!token || !shopId || !orderCode) return false;

    try {
      const res = await fetch(`${baseUrl}/v2/switch-status/cancel`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Token: token,
          ShopId: String(shopId),
        },
        body: JSON.stringify({ order_codes: [orderCode] }),
        signal: AbortSignal.timeout(8000),
      });
      const json: any = await res.json();
      const firstResult = Array.isArray(json?.data) ? json.data[0] : null;
      if (json?.code === 200 && (!firstResult || firstResult.result !== false)) {
        this.logger.log(`Đã hủy vận đơn GHN Sandbox: ${orderCode}`);
        return true;
      }
      this.logger.warn(
        `GHN Sandbox từ chối hủy vận đơn ${orderCode}: ${firstResult?.message || json?.message || JSON.stringify(json)}`,
      );
      return false;
    } catch (error: any) {
      this.logger.warn(`Lỗi hủy vận đơn GHN Sandbox: ${error?.message}`);
      return false;
    }
  }
}