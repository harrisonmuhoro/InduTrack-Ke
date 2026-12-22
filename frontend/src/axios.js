import axios from 'axios';

export const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api').replace(/\/$/, '');
export const apiOrigin = apiBaseUrl.replace(/\/api$/, '');

const api = axios.create({
  baseURL: apiBaseUrl,
  headers: {
    'Content-Type': 'application/json',
    'Accept': 'application/json'
  },
  withCredentials: true, // Required for Sanctum cookie-based authentication
  withXSRFToken: true // axios >= 1.6.2: required to send X-XSRF-TOKEN on cross-origin requests
});

export default api;
