import AsyncStorage from '@react-native-async-storage/async-storage';

// Production Render backend for FarmFresh Rescue mobile app
export const RENDER_API_URL = 'https://farmfresh-rescue.onrender.com';

const STORAGE_TOKEN_KEY = 'farmfresh_jwt_token';

const cachedBaseUrl = RENDER_API_URL;
let cachedToken = null;

export async function loadApiConfig() {
  try {
    const savedToken = await AsyncStorage.getItem(STORAGE_TOKEN_KEY);
    if (savedToken) {
      cachedToken = savedToken;
    }
  } catch (e) {
    // Ignore storage read errors on first run
  }
  return cachedBaseUrl;
}

export function getApiBaseUrl() {
  return cachedBaseUrl;
}

export function getAuthToken() {
  return cachedToken;
}

export async function setAuthToken(token) {
  cachedToken = token || null;
  if (token) {
    await AsyncStorage.setItem(STORAGE_TOKEN_KEY, token);
  } else {
    await AsyncStorage.removeItem(STORAGE_TOKEN_KEY);
  }
}

export function resolveImageUrl(photoOrUrl) {
  if (!photoOrUrl) return `${cachedBaseUrl}/static/uploads/tomatoes.jpg`;
  if (photoOrUrl.startsWith('http://') || photoOrUrl.startsWith('https://')) {
    return photoOrUrl;
  }
  if (photoOrUrl.startsWith('/')) {
    return `${cachedBaseUrl}${photoOrUrl}`;
  }
  return `${cachedBaseUrl}/static/uploads/${photoOrUrl}`;
}

export async function apiRequest(path, { method = 'GET', body = null, headers = {} } = {}) {
  const url = `${cachedBaseUrl}${path.startsWith('/') ? path : '/' + path}`;
  const reqHeaders = {
    Accept: 'application/json',
    ...headers,
  };

  if (cachedToken) {
    reqHeaders.Authorization = `Bearer ${cachedToken}`;
  }

  const options = { method, headers: reqHeaders };
  if (body !== null && method !== 'GET') {
    reqHeaders['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }

  const response = await fetch(url, options);
  const text = await response.text();
  let json = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch (e) {
    json = { success: false, error: `Unexpected server response (HTTP ${response.status})` };
  }

  if (!response.ok) {
    const errMsg = json.error || json.message || `Request failed with HTTP ${response.status}`;
    const err = new Error(errMsg);
    err.status = response.status;
    err.data = json;
    throw err;
  }

  return json;
}
