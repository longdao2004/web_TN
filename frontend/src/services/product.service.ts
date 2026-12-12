import { Product } from '../types/product';
import { ProductDetail } from '../types/product-detail';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

export const productService = {
  // 1. LẤY DANH SÁCH SẢN PHẨM (ĐỒNG BỘ GIÁ VÀ NHẬN DIỆN LÔ MỚI NHẤT)
  getProducts: async (filters?: { 
    search?: string, 
    categoryId?: string, 
    storeId?: string, 
    minPrice?: number, 
    maxPrice?: number, 
    sortBy?: string, 
    order?: 'asc' | 'desc',
    includeUnapproved?: boolean,
  }): Promise<any> => {
    let url = `${API_URL}/products`;
    if (filters) {
      const params = new URLSearchParams();
      if (filters.search) params.append('search', filters.search);
      if (filters.categoryId) params.append('categoryId', filters.categoryId);
      if (filters.storeId) params.append('storeId', filters.storeId);
      if (filters.minPrice) params.append('minPrice', filters.minPrice.toString());
      if (filters.maxPrice) params.append('maxPrice', filters.maxPrice.toString());
      if (filters.sortBy) params.append('sortBy', filters.sortBy);
      if (filters.order) params.append('order', filters.order);
      if (filters.includeUnapproved) params.append('includeUnapproved', 'true');
      const queryString = params.toString();
      if (queryString) {
        url += `?${queryString}`;
      }
    }
    const res = await fetch(url, { method: 'GET' });
    if (!res.ok) throw new Error('Lỗi khi lấy danh sách sản phẩm');
    const data = await res.json();
    const result = data.map((item: any) => {
      //  Sắp xếp lấy lô mới nhất cho từng sản phẩm ngoài danh sách
    const sorted = (item.batches || []).slice().sort((a: any, b: any) => 
        new Date(b.createdAt || b.harvestDate || 0).getTime() - new Date(a.createdAt || a.harvestDate || 0).getTime()
      );
      
      const activeBatches = (item.batches || []).filter((b: any) => 
        new Date(b.expiryDate).getTime() > Date.now()
      );
      const discountedBatch = activeBatches.find((b: any) => 
        b.originalPrice && b.originalPrice > b.price
      );
      // Nếu có lô đang giảm giá ưu tiên lấy lô đó, nếu không lấy lô mới nhất
      const latest = discountedBatch || sorted[0];
      const rawPrice = latest?.price || 0;
      const rawOriginalPrice = latest?.originalPrice || null;
      const actualPrice = rawPrice;
      let originalPrice: number | undefined = undefined;
      let isDiscounted = false;
      let discountPercent = 0;
      // Đúng chuẩn nghiệp vụ: rawPrice là giá bán, rawOriginalPrice là giá gốc niêm yết
      if (rawOriginalPrice && rawOriginalPrice > rawPrice) {
        originalPrice = rawOriginalPrice;
        isDiscounted = true;
        discountPercent = Math.round(((rawOriginalPrice - actualPrice) / rawOriginalPrice) * 100);
      }

      // KIỂM TRA SẢN PHẨM MỚI & LÔ MỚI VỀ (trong vòng 7 ngày gần nhất):
      const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
      const newestBatch = sorted[0];
      const productCreatedTime = new Date(item.createdAt || 0).getTime();
      const latestBatchTime = new Date(
        newestBatch?.createdAt || newestBatch?.harvestDate || 0
      ).getTime();

      const isProductNew =
        productCreatedTime > 0 && Date.now() - productCreatedTime <= SEVEN_DAYS_MS;

      // 1. Lô mới nhất phải còn hạn sử dụng
      const isLatestActive =
        newestBatch && new Date(newestBatch.expiryDate).getTime() > Date.now();
      // 2. Lô được thu hoạch/nhập kho trong vòng 7 ngày gần nhất
      const isWithin7Days =
        latestBatchTime > 0 && Date.now() - latestBatchTime <= SEVEN_DAYS_MS;
      const isNewBatch = Boolean(isLatestActive && isWithin7Days);
      const newestActivityAt = Math.max(productCreatedTime, latestBatchTime);

      return {
        id: item.id,
        slug: item.id,
        name: item.name,
        image: item.imageUrl || '',
        price: actualPrice, // Giá bán thực tế (khách trả)
        originalPrice: isDiscounted ? originalPrice : undefined, // Giá gốc niêm yết (gạch ngang)
        salePrice: isDiscounted ? actualPrice : undefined,
        discount: isDiscounted ? discountPercent : undefined, // Chỉ hiện khi có giảm giá (tránh hiện số 0 xấu)
        badges: [
          ...(isDiscounted ? [`-${discountPercent}%`, "Khuyến mãi"] : []),
          ...(isNewBatch ? ["Lô mới về"] : []),
        ],
        isNewBatch: isNewBatch, // Cờ nhận diện đợt hàng mới để hiện huy hiệu
        // Phía Người mua: kiểm tra hạn sử dụng & tồn kho theo đúng LÔ MỚI NHẤT (khớp 100% với logic đặt hàng ở Backend)
        // Phía Người bán/Admin (includeUnapproved = true): giữ tổng tồn kho toàn bộ các lô để quản lý kho
        isExpired: filters?.includeUnapproved
          ? item.batches?.length > 0 && !(item.batches?.some((b: any) => new Date(b.expiryDate).getTime() > Date.now()))
          : Boolean(newestBatch && new Date(newestBatch.expiryDate).getTime() <= Date.now()),
        stock: filters?.includeUnapproved
          ? item.batches?.reduce((acc: number, b: any) => acc + (b.quantity || 0), 0) || 0
          : (newestBatch?.quantity ?? 0),
        batches: item.batches || [],
        certificates: item.certificates || [],
        storeId: item.storeId || item.store?.id || '',
        store: item.store?.name || 'Cửa hàng',
        storeName: item.store?.name || 'Cửa hàng',
        storeOwnerName: item.store?.owner?.fullName || '',
        storeOwnerEmail: item.store?.owner?.email || '',
        description: item.description || '',
        origin: item.origin || 'Chưa cập nhật',
        province: item.origin || 'Chưa cập nhật',
        category: item.category?.name || '',
        isActive: item.isActive ?? true,
        // Trạng thái kiểm duyệt sản phẩm từ Backend (APPROVED | PENDING | REJECTED)
        moderationStatus: item.moderationStatus || (item.isActive === false ? 'PENDING' : 'APPROVED'),
        rejectReason: item.rejectReason || null,
        // Chuẩn hóa điểm số sao kiểu số
        rating: item.reviews?.length > 0 ? Number((item.reviews.reduce((acc: number, r: any) => acc + r.rating, 0) / item.reviews.length).toFixed(1)) : 5,
        reviewCount: item.reviews?.length || 0,
        reviews: item.reviews?.length || 0,
        soldCount: item.soldCount || 0, // Tổng số lượng đã bán tích lũy của sản phẩm (cả lô cũ và lô mới)
        latestBatchSoldCount:
          typeof item.latestBatchSoldCount === 'number'
            ? item.latestBatchSoldCount
            : (newestBatch?.soldCount ?? 0), // Số lượng đã bán riêng của lô mới nhất (phía Người mua)
        isOrganic: true,
        isFeatured: false,
        isNew: isProductNew,
        createdAt: item.createdAt,
        newestActivityAt,
        unit: item.unit || 'kg',
        logisticsTier: item.logisticsTier || 'DRY_STABLE',
      };
    });

    // Nếu người dùng chọn "Đánh giá cao":
    // Ưu tiên sản phẩm có đánh giá thật từ người mua (reviewCount > 0) lên trước, sau đó so sánh số sao
    if (filters?.sortBy === 'rating') {
      result.sort((a: any, b: any) => {
        // 1. Sản phẩm có đánh giá thật (> 0) luôn đứng trước sản phẩm 0 đánh giá
        if ((b.reviewCount > 0) !== (a.reviewCount > 0)) {
          return b.reviewCount > 0 ? 1 : -1;
        }
        // 2. So sánh điểm sao trung bình từ cao xuống thấp
        const diff = Number(b.rating) - Number(a.rating);
        if (diff !== 0) return diff;
        // 3. Nếu cùng số sao thì ưu tiên sản phẩm có nhiều lượt đánh giá hơn
        return (b.reviewCount || 0) - (a.reviewCount || 0);
      });
    }

    // Nếu người dùng chọn "Bán chạy": Sắp xếp ưu tiên theo lượt bán lô hiện tại (khớp số hiển thị trên thẻ), hòa thì xét tổng tích lũy
    if (filters?.sortBy === 'bestseller') {
      result.sort(
        (a: any, b: any) =>
          (b.latestBatchSoldCount ?? 0) - (a.latestBatchSoldCount ?? 0) ||
          (b.soldCount || 0) - (a.soldCount || 0),
      );
    }

    //  Nếu người dùng chọn sắp xếp theo giá tiền (tăng dần / giảm dần)
    if (filters?.sortBy === 'price') {
      result.sort((a: any, b: any) => {
        const priceA = a.price || 0;
        const priceB = b.price || 0;
        return filters.order === 'desc' ? priceB - priceA : priceA - priceB;
      });
    }

    return result;
  },

  // 2. CHI TIẾT SẢN PHẨM (LUÔN ƯU TIÊN LÔ HÀNG MỚI NHẤT)
  getProductBySlug: async (slug: string): Promise<ProductDetail> => {
    const res = await fetch(`${API_URL}/products/${slug}`, { method: 'GET' });
    if (!res.ok) throw new Error('Không tìm thấy sản phẩm');
    const item = await res.json();

    //  BƯỚC 1: Sắp xếp lấy Lô hàng MỚI NHẤT lên đầu tiên
    const sortedBatches = (item.batches || []).slice().sort((a: any, b: any) => {
      const timeA = new Date(b.createdAt || b.harvestDate || 0).getTime();
      const timeB = new Date(a.createdAt || a.harvestDate || 0).getTime();
      return timeA - timeB; // Giảm dần: mới nhất đứng đầu
    });
    const latestBatch = sortedBatches[0]; // Lô hàng mới nhất

    const rawBatchPrice = latestBatch?.price || 0;
    const rawBatchOriginalPrice = latestBatch?.originalPrice || null;
    const detailActualPrice = rawBatchPrice;
    let detailOriginalPrice: number | undefined = undefined;
    let isDetailDiscounted = false;
    let detailDiscountPercent = 0;
    if (rawBatchOriginalPrice && rawBatchOriginalPrice > rawBatchPrice) {
      detailOriginalPrice = rawBatchOriginalPrice;
      isDetailDiscounted = true;
      detailDiscountPercent = Math.round(((rawBatchOriginalPrice - detailActualPrice) / rawBatchOriginalPrice) * 100);
    }

    //  KIỂM TRA LÔ MỚI VỀ & SẢN PHẨM MỚI CHO TRANG CHI TIẾT
    const SEVEN_DAYS_MS_DETAIL = 7 * 24 * 60 * 60 * 1000;
    const productCreatedDetail = new Date(item.createdAt || 0).getTime();
    const isProductNewDetail =
      productCreatedDetail > 0 && Date.now() - productCreatedDetail <= SEVEN_DAYS_MS_DETAIL;
    const isLatestActiveDetail = latestBatch && new Date(latestBatch.expiryDate).getTime() > Date.now();
    const batchTimeDetail = new Date(latestBatch?.createdAt || latestBatch?.harvestDate || 0).getTime();
    const isWithin7DaysDetail = batchTimeDetail > 0 && Date.now() - batchTimeDetail <= SEVEN_DAYS_MS_DETAIL;
    const isNewBatchDetail = Boolean(isLatestActiveDetail && isWithin7DaysDetail);

    return {
      id: item.id,
      slug: item.id,
      name: item.name,
      image: item.imageUrl || '',
      images: [item.imageUrl || ''],
      //  BƯỚC 2: Hiển thị đúng Giá của Lô hàng mới nhất & Giá gốc ưu đãi
      price: isDetailDiscounted ? detailOriginalPrice! : detailActualPrice,
      salePrice: isDetailDiscounted ? detailActualPrice : undefined,
      originalPrice: isDetailDiscounted ? detailOriginalPrice : undefined,
      discount: isDetailDiscounted ? detailDiscountPercent : undefined,
      isNewBatch: isNewBatchDetail,
      badges: [
        ...(isDetailDiscounted ? [`-${detailDiscountPercent}%`, "Khuyến mãi"] : []),
        ...(isNewBatchDetail ? ["Lô mới về"] : []),
      ],
      //  Điểm sao chuẩn xác cho trang chi tiết (kiểu number)
      rating: item.reviews?.length > 0 ? Number((item.reviews.reduce((acc: number, r: any) => acc + r.rating, 0) / item.reviews.length).toFixed(1)) : 5,
      reviewCount: item.reviews?.length || 0,
      soldCount: item.soldCount || 0, // Tổng tích lũy toàn sản phẩm
      latestBatchSoldCount:
        typeof item.latestBatchSoldCount === 'number'
          ? item.latestBatchSoldCount
          : (latestBatch?.soldCount ?? 0), // Lượt bán riêng của lô mới nhất
      storeName: item.store?.name || 'Cửa hàng',
      province: item.origin || 'Chưa cập nhật',
      category: item.category?.name || '',
      // Đồng bộ hạn sử dụng và tồn kho hiển thị theo đúng LÔ MỚI NHẤT (tránh lệch số khi sản phẩm có nhiều lô cũ)
      isExpired: Boolean(latestBatch && new Date(latestBatch.expiryDate).getTime() <= Date.now()),
      stock: latestBatch?.quantity ?? 0,
      isOrganic: true,
      isFeatured: false,
      isNew: isProductNewDetail,
      unit: item.unit || 'kg',
      logisticsTier: item.logisticsTier || 'DRY_STABLE',
      description: item.description || '',
      specifications: {
        "Xuất xứ": item.origin || 'Đang cập nhật',
        "Đơn vị tính": item.unit || 'Đang cập nhật',
        "Danh mục": item.category?.name || 'Đang cập nhật'
      },
      store: {
        id: item.store?.id || '',
        slug: item.store?.id || '',
        name: item.store?.name || '',
        logo: item.store?.logoUrl || '',
        address: item.store?.address || 'Đang cập nhật',
        rating: item.store?.rating ?? 5,
        productCount: item.store?._count?.products ?? item.store?.products?.length ?? 0,
        responseRate: 100,
        joinedAt: '',
        isTrusted: Boolean(item.store?.isTrusted),
      },
      certificates: item.certificates?.map((cert: any) => ({
        id: cert.id,
        name: cert.name,
        image: cert.imageUrl,
        issuedBy: cert.issuer || 'Chưa cập nhật',
        issuedDate: cert.issueDate || '',
        expiryDate: cert.expiryDate || '',
        description: '',
      })) || [],
      //  BƯỚC 3: Hiển thị đúng Ngày thu hoạch, Hạn dùng & Thông tin của Lô hàng mới nhất
      batch: {
        id: latestBatch?.id || '',
        harvestDate: latestBatch?.harvestDate || '',
        packDate: '',
        expiryDate: latestBatch?.expiryDate || '',
        weight: '',
        specification: latestBatch?.specification || 'Chưa cập nhật',
        storageCondition: latestBatch?.storageCondition || 'Chưa cập nhật',
        origin: item.origin || '',
      },
      reviews: item.reviews?.map((r: any) => ({
        id: r.id,
        customerName: r.user?.fullName || 'Người dùng ẩn danh',
        avatar: r.user?.avatarUrl || `https://ui-avatars.com/api/?name=${(r.user?.fullName || 'U').charAt(0)}`,
        rating: r.rating,
        date: new Date(r.createdAt).toLocaleDateString('vi-VN'),
        content: r.comment,
        likes: 0,
        images: []
      })) || [],
      relatedProducts: [],
    };
  },
  
  // 3. THÊM SẢN PHẨM MỚI (FormData có upload ảnh)
  createProduct: async (formData: FormData) => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    
    const res = await fetch(`${API_URL}/products`, {
      method: 'POST',
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: formData,
    });
    
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.message || 'Lỗi khi tạo sản phẩm');
    }
    
    return res.json();
  },

  // 4. CẬP NHẬT SẢN PHẨM
  updateProduct: async (id: string, data: FormData) => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    const res = await fetch(`${API_URL}/products/${id}`, {
      method: 'PATCH',
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: data,
    });
    if (!res.ok) throw new Error('Lỗi khi cập nhật sản phẩm');
    return res.json();
  },

  // 5. XÓA SẢN PHẨM
  deleteProduct: async (id: string) => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    const res = await fetch(`${API_URL}/products/${id}`, {
      method: 'DELETE',
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
    if (!res.ok) throw new Error('Lỗi khi xóa sản phẩm');
    return res.json();
  },

  // 6. ADMIN KIỂM DUYỆT SẢN PHẨM (PHÊ DUYỆT HOẶC TỪ CHỐI KÈM LÝ DO)
  moderateProduct: async (
    id: string,
    action: 'APPROVE' | 'REJECT',
    reason?: string,
    approveCertificates?: boolean,
  ) => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    const res = await fetch(`${API_URL}/products/${id}/moderate`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ action, reason, approveCertificates }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      const msg = Array.isArray(err?.message) ? err.message[0] : err?.message;
      throw new Error(msg || 'Lỗi khi kiểm duyệt sản phẩm');
    }
    return res.json();
  },
};