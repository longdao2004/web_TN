import {
  isCertificateVisibleToBuyer,
  parseCertificate,
} from '../certificates/certificate-meta.helper';

// Ngưỡng tiêu chuẩn xét duyệt tự động danh hiệu "Cửa hàng uy tín"
export const STORE_TRUST_CRITERIA = {
  MIN_COMPLETED_ORDERS: 3, // Tối thiểu 3 đơn giao thành công
  MIN_RATING: 4.5, // Điểm trung bình từ 4.5 sao trở lên
  MIN_REVIEWS: 1, // Phải có ít nhất 1 đánh giá thật từ người mua
  MAX_SELLER_CANCEL_RATE: 20, // Tỷ lệ hủy do lỗi Shop tối đa 20%
  MIN_VALID_CERTIFICATES: 1, // Có ít nhất 1 chứng nhận hợp lệ trên SP đang mở bán
};

export interface StoreTrustMetrics {
  completedOrders: number;
  sellerCancelledOrders: number;
  sellerCancelRate: number;
  rating: number;
  reviewsCount: number;
  validCertificatesCount: number;
  checks: {
    ordersPassed: boolean;
    ratingPassed: boolean;
    cancelRatePassed: boolean;
    certificatesPassed: boolean;
  };
}

/**
 * Đánh giá tự động trạng thái "Cửa hàng uy tín" từ dữ liệu giao dịch, đánh giá và chứng nhận thật.
 */
export function evaluateStoreTrust(params: {
  products?: Array<{
    isActive?: boolean;
    batches?: Array<{ expiryDate: Date | string }>;
    reviews?: Array<{ rating: number }>;
    certificates?: Array<{ name: string; imageUrl?: string }>;
  }>;
  orders?: Array<{
    status: string;
    shippingAddress?: string | null;
  }>;
}): {
  isTrusted: boolean;
  rating: number;
  reviewsCount: number;
  activeProductsCount: number;
  trustMetrics: StoreTrustMetrics;
} {
  const now = Date.now();
  const products = params.products || [];
  const orders = params.orders || [];

  // 1. Tính điểm sao trung bình & tổng lượt đánh giá thật
  const allReviews = products.flatMap((p) => p.reviews || []);
  const reviewsCount = allReviews.length;
  const rating =
    reviewsCount > 0
      ? Number(
          (
            allReviews.reduce((sum, r) => sum + r.rating, 0) / reviewsCount
          ).toFixed(1),
        )
      : 5.0;

  // 2. Lọc sản phẩm đang mở bán hợp lệ & đếm số chứng nhận hợp lệ
  const activeProducts = products.filter((p) => {
    if (!p.isActive) return false;
    const latestBatch = p.batches?.[0];
    return Boolean(
      latestBatch && new Date(latestBatch.expiryDate).getTime() > now,
    );
  });

  const validCertificatesCount = activeProducts.reduce((count, p) => {
    const valid = (p.certificates || [])
      .map((c) => parseCertificate(c))
      .filter((c) => isCertificateVisibleToBuyer(c)).length;
    return count + valid;
  }, 0);

  // 3. Đếm đơn hoàn thành & đơn bị hủy do lỗi của Shop ([CANCEL_INFO]:SELLER)
  const completedOrders = orders.filter((o) => o.status === 'COMPLETED').length;
  const sellerCancelledOrders = orders.filter(
    (o) =>
      o.status === 'CANCELLED' &&
      (o.shippingAddress || '').includes('[CANCEL_INFO]:SELLER'),
  ).length;

  const evaluatedOrders = completedOrders + sellerCancelledOrders;
  const sellerCancelRate =
    evaluatedOrders > 0
      ? Math.round((sellerCancelledOrders / evaluatedOrders) * 100)
      : 0;

  // 4. Đối chiếu từng tiêu chí
  const checks = {
    ordersPassed: completedOrders >= STORE_TRUST_CRITERIA.MIN_COMPLETED_ORDERS,
    ratingPassed:
      reviewsCount >= STORE_TRUST_CRITERIA.MIN_REVIEWS &&
      rating >= STORE_TRUST_CRITERIA.MIN_RATING,
    cancelRatePassed:
      sellerCancelRate <= STORE_TRUST_CRITERIA.MAX_SELLER_CANCEL_RATE,
    certificatesPassed:
      validCertificatesCount >= STORE_TRUST_CRITERIA.MIN_VALID_CERTIFICATES,
  };

  const isTrusted =
    checks.ordersPassed &&
    checks.ratingPassed &&
    checks.cancelRatePassed &&
    checks.certificatesPassed;

  return {
    isTrusted,
    rating,
    reviewsCount,
    activeProductsCount: activeProducts.length,
    trustMetrics: {
      completedOrders,
      sellerCancelledOrders,
      sellerCancelRate,
      rating,
      reviewsCount,
      validCertificatesCount,
      checks,
    },
  };
}