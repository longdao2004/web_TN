export interface Store {
  id: string;
  slug: string;
  name: string;
  logo: string;
  banner: string;
  address: string;
  description: string;
  certificates: string[] | { name: string; description: string; icon: string }[];
  productsCount: number;
  rating: number;
  reviewsCount: number;
  joinDate?: string;
  isFeatured?: boolean;
  // Tự động xét duyệt danh hiệu "Cửa hàng uy tín" từ dữ liệu vận hành & chứng nhận thật
  isTrusted?: boolean;
  trustMetrics?: {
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
  };
  phone?: string;
  email?: string;
  website?: string;
  statistics?: {
    totalProducts: number;
    totalSold?: number;
    totalCustomers?: number;
    responseRate?: string;
    averageRating: number;
  };
}
