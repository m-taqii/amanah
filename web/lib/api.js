export const API_BASE_URL = "/api";

const TOKEN_KEY = "amanah_org_token";

export function getStoredToken() {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token) {
  if (typeof window === "undefined") return;
  if (token) {
    window.localStorage.setItem(TOKEN_KEY, token);
  } else {
    window.localStorage.removeItem(TOKEN_KEY);
  }
}

async function apiRequest(path, options = {}) {
  const token = getStoredToken();
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let res;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
    });
  } catch (networkErr) {
    throw new Error(
      networkErr?.message && networkErr.message !== "Failed to fetch"
        ? networkErr.message
        : "Unable to reach server. Make sure the web and API servers are running."
    );
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export function registerOrganization({
  name,
  email,
  phone,
  address,
  registrationNumber,
  password,
}) {
  return apiRequest("/organizations/register", {
    method: "POST",
    body: JSON.stringify({
      name,
      email,
      phone,
      address,
      registrationNumber,
      password,
    }),
  });
}

export function loginOrganization({ identifier, password }) {
  return apiRequest("/organizations/login", {
    method: "POST",
    body: JSON.stringify({ identifier, password }),
  });
}

export function getMyOrganization() {
  return apiRequest("/organizations/me");
}

export function updateOrganizationProfile({
  name,
  phone,
  address,
  registrationNumber,
}) {
  return apiRequest("/organizations/me", {
    method: "PATCH",
    body: JSON.stringify({ name, phone, address, registrationNumber }),
  });
}

export function verifyOrganization(id, isVerified = true) {
  return apiRequest(`/organizations/${id}/verify`, {
    method: "PATCH",
    body: JSON.stringify({ isVerified }),
  });
}

export function getVolunteers() {
  return apiRequest("/volunteers");
}

export function createVolunteer({ name, email, phone, address, password }) {
  return apiRequest("/volunteers/register", {
    method: "POST",
    body: JSON.stringify({ name, email, phone, address, password }),
  });
}

export function verifyVolunteer(volunteerId, isVerified) {
  return apiRequest(`/volunteers/${volunteerId}/verify`, {
    method: "PATCH",
    body: JSON.stringify({ isVerified }),
  });
}

export function removeVolunteer(volunteerId) {
  return apiRequest(`/volunteers/${volunteerId}`, {
    method: "DELETE",
  });
}

export function getOrganizationClaims() {
  return apiRequest("/donations/my");
}

export function getAvailableDonations() {
  return apiRequest("/donations");
}
