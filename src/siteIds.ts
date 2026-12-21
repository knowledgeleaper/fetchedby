export const SITE_ID_PATTERN = /^[a-z0-9._-]{1,64}$/;
export const SITE_ID_RULE = 'Site ID: 1-64 letters, numbers, ".", "_" or "-" (stored in lowercase).';

// Used in the published x402 examples; if one existed, a crawler replaying the example would get 409 instead of 402
export const EXAMPLE_SITE_IDS = new Set(['my-site', 'my-docs']);
export const EXAMPLE_SITE_ID_RULE = '"my-site" and "my-docs" are reserved for examples; pick another site ID.';

// Lowercase so "MySite" and "mysite" can't both exist as look-alikes
export const normaliseSiteId = (raw: unknown): string => (typeof raw === 'string' ? raw.trim().toLowerCase() : '');
