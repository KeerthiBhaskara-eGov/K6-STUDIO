// helpers/auth.js
// OAuth2 login for DIGIT platform (Resource Owner Password flow)
// Tokens are cached per-VU for the lifetime of the test.
// On a 401 the token is cleared; it will be refreshed on the next call.

import http from 'k6/http';
import { check } from 'k6';

// Per-VU token cache (lives for the duration of the VU's lifetime)
const tokenCache = {};

/**
 * Obtain (or return cached) OAuth token for a given environment config.
 *
 * @param {object} env  - One entry from environments.js  { baseUrl, tenantId, credentials }
 * @param {string} vuId - Unique key to cache the token against (e.g. `${__VU}`)
 * @returns {string}      Bearer token string
 */
export function getAuthToken(env, vuId) {
  if (tokenCache[vuId]) {
    return tokenCache[vuId];
  }

  const { baseUrl, tenantId, credentials } = env;
  const { username, password, userType } = credentials;

  const url = `${baseUrl}/user/oauth/token?_=${Date.now()}`;

  const payload = [
    `username=${encodeURIComponent(username)}`,
    `password=${encodeURIComponent(password)}`,
    `check=true`,
    `userType=${encodeURIComponent(userType)}`,
    `tenantId=${encodeURIComponent(tenantId)}`,
    `scope=read`,
    `grant_type=password`,
  ].join('&');

  const params = {
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Authorization': 'Basic ZWdvdi11c2VyLWNsaWVudDo=',
      'Accept': 'application/json, text/plain, */*',
    },
  };

  const res = http.post(url, payload, params);

  const ok = check(res, {
    'auth: status 200': (r) => r.status === 200,
    'auth: has access_token': (r) => {
      try { return !!JSON.parse(r.body).access_token; } catch { return false; }
    },
  });

  if (!ok) {
    console.error(`[auth] Login failed for VU ${vuId}: ${res.status} ${res.body}`);
    return null;
  }

  const token = JSON.parse(res.body).access_token;
  tokenCache[vuId] = token;
  return token;
}

/**
 * Invalidate cached token (call this when you receive a 401).
 *
 * @param {string} vuId
 */
export function clearAuthToken(vuId) {
  delete tokenCache[vuId];
}

/**
 * Build a standard RequestInfo block for DIGIT API payloads.
 *
 * @param {string} token     - Bearer token
 * @param {object} userInfo  - User info object (from login response or hardcoded)
 * @returns {object}
 */
export function buildRequestInfo(token, userInfo) {
  return {
    apiId: 'Rainmaker',
    authToken: token,
    userInfo: userInfo,
    msgId: `${Date.now()}|en_IN`,
    plainAccessRequest: {},
  };
}
