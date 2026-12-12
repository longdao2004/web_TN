export interface Category {
  id: string;
  name: string;
  slug: string;
  count?: number;
}

export interface FilterOption {
  label: string;
  value: string;
  count?: number;
}

export interface SortOption {
  label: string;
  value: string;
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  image: string;
  price: number;
  salePrice?: number;
  originalPrice?: number;
  discount?: number;
  rating: number;
  reviewCount: number;
  storeId?: string;
  store?: string | { id?: string; name?: string };
  storeName: string;
  province: string;
  category: string;
  certificate?: string[];
  stock: number;
  isExpired?: boolean;
  isOrganic: boolean;
  isFeatured: boolean;
  isNew: boolean;
  unit: string;
  isNewBatch?: boolean;
  badges?: string[];
  // Tổng số lượng đã bán tích lũy của sản phẩm (cả lô cũ & lô mới - dùng cho Người bán/thống kê)
  soldCount?: number;
  // Số lượng đã bán riêng của lô hàng mới nhất (dùng hiển thị phía Người mua)
  latestBatchSoldCount?: number;
  logisticsTier?: 'ULTRA_FRESH' | 'CHILLED' | 'DRY_STABLE';
}
