import { create } from 'zustand';
import { CartItem } from '@/types/cart';
import { cartService } from '@/services/cart.service';

interface CartState {
  items: CartItem[];
  totalItems: number;
  buyNowItem: CartItem | null;
  fetchCart: () => Promise<void>;
  addItem: (item: CartItem, quantity: number) => Promise<boolean>;
  removeItem: (id: string) => Promise<void>;
  updateQuantity: (id: string, quantity: number) => Promise<void>;
  clearCart: () => void;
  setBuyNowItem: (item: CartItem) => void;
  clearBuyNowItem: () => void;
}

const getInitialBuyNowItem = () => {
  if (typeof window === 'undefined') return null;
  try {
    const item = sessionStorage.getItem('buyNowItem');
    return item ? JSON.parse(item) : null;
  } catch (error) {
    console.error('Lỗi đọc buyNowItem từ sessionStorage:', error);
    return null;
  }
};

// Bỏ qua log console đối với lỗi xác thực 401 vì UI sẽ tự thông báo và chuyển hướng sang trang đăng nhập
const logUnexpectedCartError = (error: unknown) => {
  if (error instanceof Error && error.message === 'UNAUTHORIZED') return;
  console.error(error);
};

export const useCartStore = create<CartState>((set) => ({
  items: [],
  totalItems: 0,
  // Khởi tạo: Đọc an toàn từ sessionStorage nếu có sẵn để giữ trạng thái khi F5
  buyNowItem: getInitialBuyNowItem(),

  fetchCart: async () => {
    try {
      const data = await cartService.getCart();
      set({
        items: data.items,
        totalItems: data.items.reduce(
          (acc: number, item: CartItem) => acc + item.quantity,
          0,
        ),
      });
    } catch {
      set({ items: [], totalItems: 0 });
    }
  },

  addItem: async (newItem, quantity) => {
    try {
      await cartService.addToCart(newItem.id, quantity);
      const data = await cartService.getCart();
      set({
        items: data.items,
        totalItems: data.items.reduce(
          (acc: number, item: CartItem) => acc + item.quantity,
          0,
        ),
      });
      return true;
    } catch (e) {
      // Ném lỗi về cho component gọi để hiển thị toast phù hợp, tránh bật Next.js Console Error overlay
      throw e;
    }
  },

  removeItem: async (id) => {
    try {
      await cartService.removeCartItem(id);
      const data = await cartService.getCart();
      set({
        items: data.items,
        totalItems: data.items.reduce(
          (acc: number, item: CartItem) => acc + item.quantity,
          0,
        ),
      });
    } catch (e) {
      logUnexpectedCartError(e);
    }
  },

  updateQuantity: async (id, quantity) => {
    try {
      await cartService.updateCartItem(id, quantity);
      const data = await cartService.getCart();
      set({
        items: data.items,
        totalItems: data.items.reduce(
          (acc: number, item: CartItem) => acc + item.quantity,
          0,
        ),
      });
    } catch (e) {
      logUnexpectedCartError(e);
    }
  },

  clearCart: () => set({ items: [], totalItems: 0 }),

  setBuyNowItem: (item) => {
    if (typeof window !== 'undefined') {
      sessionStorage.setItem('buyNowItem', JSON.stringify(item));
    }
    set({ buyNowItem: item });
  },

  clearBuyNowItem: () => {
    if (typeof window !== 'undefined') {
      sessionStorage.removeItem('buyNowItem');
    }
    set({ buyNowItem: null });
  },
}));