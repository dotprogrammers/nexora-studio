'use strict';

const STUDIO_URL = 'https://studio.cuteadmoa.site';
const STUDIO_ORIGIN = new URL(STUDIO_URL).origin;

function isStudioURL(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.origin === STUDIO_ORIGIN && !url.username && !url.password;
  } catch {
    return false;
  }
}

function isDocumentAllowed(value, offlineURL) {
  return isStudioURL(value) || value === offlineURL;
}

function isRequestAllowed({ url, resourceType }, offlineURL) {
  if (resourceType === 'mainFrame' || resourceType === 'subFrame') {
    return isDocumentAllowed(url, offlineURL);
  }
  try {
    const parsed = new URL(url);
    // HTTPS resources/CDNs are allowed; document navigation remains origin-bound.
    return ['https:', 'wss:', 'data:', 'blob:'].includes(parsed.protocol)
      || url === offlineURL;
  } catch {
    return false;
  }
}

module.exports = { STUDIO_URL, STUDIO_ORIGIN, isStudioURL, isDocumentAllowed, isRequestAllowed };
