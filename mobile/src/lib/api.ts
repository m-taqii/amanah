import { create } from 'axios';
import * as SecureStore from 'expo-secure-store';

export const API_BASE_URL = (process.env.EXPO_PUBLIC_API_URL || '').trim().replace(/\/+$/, '');

const api = create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Automatically attach stored JWT token to all outgoing requests
api.interceptors.request.use(async (config) => {
  try {
    const token = await SecureStore.getItemAsync('userToken');
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  } catch {
    // Ignore secure store read failure
  }
  return config;
});

function isEmail(identifier: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(identifier);
}

async function login(identifier: string | null, password: string, role?: string): Promise<any> {
  if (!identifier || !identifier.trim()) {
    throw new Error('Email or phone number is required');
  }

  const trimmed = identifier.trim();
  const isEmailId = isEmail(trimmed);

  const response = await api.post('/user/login', {
    identifier: trimmed,
    email: isEmailId ? trimmed.toLowerCase() : null,
    phone: !isEmailId ? trimmed : null,
    password: password,
    role: role,
  });
  return response.data;
}

async function register(
  name: string,
  email: string,
  phone: string,
  password: string,
  role: string,
  address: string
): Promise<any> {
  if (!email && !phone) {
    throw new Error('Email or phone number is required');
  }

  const response = await api.post('/user/register', {
    name: name.trim(),
    email: email ? email.trim().toLowerCase() : null,
    phone: phone ? phone.trim() : null,
    password: password,
    role: role,
    address: address,
  });
  return response.data;
}

async function updateProfile(data: {
  name?: string;
  phone?: string;
  address?: string;
  role?: string;
}): Promise<any> {
  const response = await api.patch('/user/me', data);
  return response.data;
}

export interface DonationPayload {
  title: string;
  amount: number;
  pickupLocation?: string;
  collectBy: string | Date;
  imageUrl?: string;
  notes?: string;
  status?: 'available' | 'claimed' | 'expired';
}

// Create donation (accepts either FormData with an attached 'image' file, or JSON with imageUrl)
async function createDonation(data: FormData | DonationPayload): Promise<any> {
  const isFormData = typeof FormData !== 'undefined' && data instanceof FormData;
  const response = await api.post('/donations', data, {
    headers: isFormData ? { 'Content-Type': 'multipart/form-data' } : undefined,
    timeout: isFormData ? 30000 : 15000,
  });

  return response.data;
}

// Update an existing donation (supports FormData or partial JSON)
async function updateDonation(
  id: number | string,
  data: FormData | Partial<DonationPayload>
): Promise<any> {
  const isFormData = typeof FormData !== 'undefined' && data instanceof FormData;
  const response = await api.patch(`/donations/${id}`, data, {
    headers: isFormData ? { 'Content-Type': 'multipart/form-data' } : undefined,
    timeout: isFormData ? 30000 : 15000,
  });
  return response.data;
}

// Delete a donation owned by the authenticated user
async function deleteDonation(id: number | string): Promise<any> {
  const response = await api.delete(`/donations/${id}`);
  return response.data;
}

// Get all donations
async function getDonations(): Promise<any> {
  const response = await api.get('/donations');
  return response.data;
}

// Get donations created by the current authenticated user
async function getMyDonations(): Promise<any> {
  const response = await api.get('/donations/my');
  return response.data;
}

// Update donation status or fields
async function updateDonationStatus(
  id: number | string,
  status: 'available' | 'claimed' | 'expired'
): Promise<any> {
  const response = await api.patch(`/donations/${id}`, { status });
  return response.data;
}

export {
  login,
  register,
  updateProfile,
  createDonation,
  updateDonation,
  deleteDonation,
  getDonations,
  getMyDonations,
  updateDonationStatus,
};
export default api;
