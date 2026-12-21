import { create } from 'axios';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

export const API_BASE_URL = (process.env.EXPO_PUBLIC_API_URL || '').trim().replace(/\/+$/, '');

export type AccountRole = 'donor' | 'volunteer';

const ROLE_BASE_PATH: Record<AccountRole, string> = {
  donor: '/donors',
  volunteer: '/volunteers',
};

let inMemoryToken: string | null = null;
let unauthorizedHandler: (() => void) | null = null;

export function setApiAuthToken(token: string | null) {
  inMemoryToken = token;
}

export function registerUnauthorizedHandler(handler: (() => void) | null) {
  unauthorizedHandler = handler;
}

export async function getStoredAuthItem(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    try {
      return typeof window !== 'undefined' ? window.localStorage.getItem(key) : null;
    } catch {
      return null;
    }
  }
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

export async function setStoredAuthItem(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      if (typeof window !== 'undefined') window.localStorage.setItem(key, value);
    } catch {
      // Ignore web storage failure
    }
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

export async function removeStoredAuthItem(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      if (typeof window !== 'undefined') window.localStorage.removeItem(key);
    } catch {
      // Ignore web storage removal failure
    }
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

const api = create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Automatically attach in-memory or stored JWT token to all outgoing requests
api.interceptors.request.use(async (config) => {
  try {
    const token = inMemoryToken || (await getStoredAuthItem('userToken'));
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  } catch {
    // Ignore storage read failure
  }
  return config;
});

// Clear stale/expired JWT sessions cleanly on 401 from protected endpoints
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const url = String(error?.config?.url || '');
    const isAuthEndpoint = url.includes('/login') || url.includes('/register');
    if (status === 401 && !isAuthEndpoint && unauthorizedHandler) {
      unauthorizedHandler();
    }
    return Promise.reject(error);
  }
);

async function resolveRolePath(role?: AccountRole): Promise<string> {
  if (role && ROLE_BASE_PATH[role]) {
    return ROLE_BASE_PATH[role];
  }
  try {
    const savedRole = await getStoredAuthItem('userRole');
    if (savedRole === 'donor' || savedRole === 'volunteer') {
      return ROLE_BASE_PATH[savedRole];
    }
  } catch {
    // Ignore storage read failure
  }
  return ROLE_BASE_PATH.donor;
}

function isEmail(identifier: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(identifier);
}

async function login(
  identifier: string | null,
  password: string,
  role: AccountRole = 'donor'
): Promise<any> {
  if (!identifier || !identifier.trim()) {
    throw new Error('Email or phone number is required');
  }

  const trimmed = identifier.trim();
  const isEmailId = isEmail(trimmed);
  const basePath = await resolveRolePath(role);

  const response = await api.post(`${basePath}/login`, {
    identifier: trimmed,
    email: isEmailId ? trimmed.toLowerCase() : null,
    phone: !isEmailId ? trimmed : null,
    password: password,
  });
  return response.data;
}

async function register(
  name: string,
  email: string,
  phone: string,
  password: string,
  address: string
): Promise<any> {
  if (!email && !phone) {
    throw new Error('Email or phone number is required');
  }

  const response = await api.post('/donors/register', {
    name: name.trim(),
    email: email ? email.trim().toLowerCase() : null,
    phone: phone ? phone.trim() : null,
    password: password,
    address: address,
  });
  return response.data;
}

async function getMe(role?: AccountRole): Promise<any> {
  const basePath = await resolveRolePath(role);
  const response = await api.get(`${basePath}/me`);
  return response.data;
}

async function updateProfile(
  data: {
    name?: string;
    phone?: string;
    address?: string;
  },
  role?: AccountRole
): Promise<any> {
  const basePath = await resolveRolePath(role);
  const response = await api.patch(`${basePath}/me`, data);
  return response.data;
}

export interface DonationPayload {
  title: string;
  amount: number;
  lat?: number;
  lng?: number;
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

// Get all donations sorted by expiry urgency by default
async function getDonations(sort: 'soonest' | 'newest' | 'servings' = 'soonest'): Promise<any> {
  const response = await api.get('/donations', { params: { sort } });
  return response.data;
}

// Get donations created by donor or claimed by volunteer
async function getMyDonations(sort: 'soonest' | 'newest' | 'servings' = 'soonest'): Promise<any> {
  const response = await api.get('/donations/my', { params: { sort } });
  return response.data;
}

// Update donation status or fields
async function updateDonationStatus(
  id: number | string,
  status: 'available' | 'claimed' | 'collected' | 'delivered' | 'rejected' | 'expired'
): Promise<any> {
  const response = await api.patch(`/donations/${id}`, { status });
  return response.data;
}

// Verify 6-digit donor pickup OTP provided at pickup location
async function verifyDonationOtp(id: number | string, otp: string): Promise<any> {
  const response = await api.post(`/donations/${id}/verify-otp`, { otp });
  return response.data;
}

// Submit volunteer inspection decision after OTP verification (accept or reject with reason)
async function submitPickupDecision(
  id: number | string,
  decision: 'accept' | 'reject',
  reason?: string
): Promise<any> {
  const response = await api.post(`/donations/${id}/pickup-decision`, {
    decision,
    ...(reason ? { reason } : {}),
  });
  return response.data;
}

// Record the authenticated volunteer's current GPS coordinates
async function updateVolunteerLocation(lat: number, lng: number): Promise<any> {
  const response = await api.patch('/volunteers/location', { lat, lng });
  return response.data;
}

export {
  login,
  register,
  getMe,
  updateProfile,
  createDonation,
  updateDonation,
  deleteDonation,
  getDonations,
  getMyDonations,
  updateDonationStatus,
  verifyDonationOtp,
  submitPickupDecision,
  updateVolunteerLocation,
};
export default api;
