const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

const getAuthHeader = (): Record<string, string> => {
  const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
  return token ? { Authorization: `Bearer ${token}` } : {};
};

const extractError = async (res: Response, fallback: string) => {
  const err = await res.json().catch(() => ({}));
  if (Array.isArray(err?.message) && err.message.length > 0) return String(err.message[0]);
  return err?.message || fallback;
};

export const certificateService = {
  // 1. Tạo chứng nhận mới (hỗ trợ cả JSON và FormData có file ảnh `image`)
  createCertificate: async (
    data:
      | FormData
      | {
          productId: string;
          name: string;
          issuer?: string;
          issueDate: string;
          expiryDate?: string;
          imageUrl?: string;
        },
  ) => {
    const isFormData = typeof FormData !== 'undefined' && data instanceof FormData;
    const res = await fetch(`${API_URL}/certificates`, {
      method: 'POST',
      headers: {
        ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
        ...getAuthHeader(),
      },
      body: isFormData ? data : JSON.stringify(data),
    });
    if (!res.ok) {
      throw new Error(await extractError(res, 'Lỗi khi tạo chứng nhận'));
    }
    return res.json();
  },

  // 2. Cập nhật thông tin hoặc ảnh chứng nhận (hỗ trợ cả JSON và FormData)
  updateCertificate: async (
    id: string,
    data:
      | FormData
      | {
          name?: string;
          issuer?: string;
          issueDate?: string;
          expiryDate?: string;
          imageUrl?: string;
        },
  ) => {
    const isFormData = typeof FormData !== 'undefined' && data instanceof FormData;
    const res = await fetch(`${API_URL}/certificates/${id}`, {
      method: 'PATCH',
      headers: {
        ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
        ...getAuthHeader(),
      },
      body: isFormData ? data : JSON.stringify(data),
    });
    if (!res.ok) {
      throw new Error(await extractError(res, 'Lỗi khi cập nhật chứng nhận'));
    }
    return res.json();
  },

  // 3. Xóa chứng nhận khỏi sản phẩm
  deleteCertificate: async (id: string) => {
    const res = await fetch(`${API_URL}/certificates/${id}`, {
      method: 'DELETE',
      headers: getAuthHeader(),
    });
    if (!res.ok) {
      throw new Error(await extractError(res, 'Lỗi khi xóa chứng nhận'));
    }
    return res.json();
  },

  // 4. ADMIN: Lấy toàn bộ chứng nhận trên sàn để kiểm duyệt
  getAllForAdmin: async () => {
    const res = await fetch(`${API_URL}/certificates/admin`, {
      method: 'GET',
      headers: getAuthHeader(),
    });
    if (!res.ok) {
      throw new Error(await extractError(res, 'Không thể tải danh sách chứng nhận'));
    }
    return res.json();
  },

  // 5. ADMIN: Phê duyệt hoặc Từ chối chứng nhận (kèm lý do)
  moderateCertificate: async (
    id: string,
    action: 'APPROVE' | 'REJECT',
    reason?: string,
  ) => {
    const res = await fetch(`${API_URL}/certificates/${id}/moderate`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeader(),
      },
      body: JSON.stringify({ action, reason }),
    });
    if (!res.ok) {
      throw new Error(await extractError(res, 'Lỗi khi kiểm duyệt chứng nhận'));
    }
    return res.json();
  },
};
