import { CartItem } from '../types/cart';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

const getHeaders = () => {
  const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
};

export const cartService = {
  getCart: async () => {
    const res = await fetch(`${API_URL}/cart`, { method: 'GET', headers: getHeaders() });
    if (!res.ok) {
      if (res.status === 401) throw new Error('UNAUTHORIZED');
      throw new Error('Không thể tải giỏ hàng');
    }
    const data = await res.json();
        return {
      ...data,
      items: data.items.map((item: any): CartItem => ({
        id: item.cartItemId,
        productId: item.productId,
        slug: item.productId,
        name: item.productName,
        category: 'Nông sản',
        image: item.imageUrl || '/images/products/cachuabi.avif',
        price: item.pricePerUnit,
        unit: item.unit || 'kg',
        specification: item.specification || undefined,
        quantity: item.quantity,
        maxQuantity: item.availableStock ?? 99,
        isExpired: item.isExpired ?? false,
        expiryDate: item.expiryDate,
        logisticsTier: item.logisticsTier || 'DRY_STABLE',
        store: item.store || {
          id: '1',
          name: 'Cửa hàng nông sản',
          slug: 'cua-hang',
        },
      }))
    };
  },
  addToCart: async (productId: string, quantity: number) => {
    const res = await fetch(`${API_URL}/cart/items`, { method: 'POST', headers: getHeaders(), body: JSON.stringify({ productId, quantity }) });
    if (!res.ok) {
      if (res.status === 401) throw new Error('UNAUTHORIZED');
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.message || 'Không thể thêm vào giỏ hàng');
    }
    return res.json();
  },
  updateCartItem: async (cartItemId: string, quantity: number) => {
    const res = await fetch(`${API_URL}/cart/items/${cartItemId}`, { method: 'PATCH', headers: getHeaders(), body: JSON.stringify({ quantity }) });
    if (!res.ok) {
      if (res.status === 401) throw new Error('UNAUTHORIZED');
      throw new Error('Không thể cập nhật số lượng');
    }
    return res.json();
  },
  removeCartItem: async (cartItemId: string) => {
    const res = await fetch(`${API_URL}/cart/items/${cartItemId}`, { method: 'DELETE', headers: getHeaders() });
    if (!res.ok) {
      if (res.status === 401) throw new Error('UNAUTHORIZED');
      throw new Error('Không thể xóa sản phẩm khỏi giỏ hàng');
    }
    return res.json();
  }
};
