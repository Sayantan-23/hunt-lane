import { METRO_HOST } from '@/lib/api-base';
import appManifest from '../../app.json';

const webOrigin =
  process.env.EXPO_PUBLIC_WEB_URL?.trim().replace(/\/+$/, '') || `http://${METRO_HOST}:8080`;

/**
 * Centralized App Configuration & Branding
 *
 * Single source of truth for application identity, naming, tagline, and release metadata.
 * If the app name or branding changes, updating this file propagates across the entire mobile client.
 */
export const APP_CONFIG = {
  name: 'HuntLane',
  shortName: 'HuntLane',
  tagline: 'Your private career companion',
  version: '1.0.0',
  buildNumber: '1',
  packageId: appManifest.expo.android.package,
  links: {
    website: webOrigin,
    privacy: `${webOrigin}/privacy`,
    terms: `${webOrigin}/terms`,
    resumes: `${webOrigin}/app/resumes`,
  },
} as const;

export type AppConfig = typeof APP_CONFIG;
