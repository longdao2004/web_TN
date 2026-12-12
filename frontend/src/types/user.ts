export type Role = 'BUYER' | 'SELLER' | 'ADMIN';

export interface UserShippingRegion {
  provinceId: number;
  districtId: number;
  wardCode: string;
  streetDetail?: string;
}

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  phone?: string | null;
  address?: string | null;
  shippingRegion?: UserShippingRegion | null;
  avatarUrl?: string | null;
  role: Role;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateProfileRequest {
  fullName?: string;
  phone?: string;
  address?: string;
  provinceId?: number;
  districtId?: number;
  wardCode?: string;
  streetDetail?: string;
}
