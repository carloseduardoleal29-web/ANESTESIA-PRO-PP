// Helper to resolve asset URLs correctly across any base path (e.g. GitHub Pages /ANESTESIA-PRO-PP/)
export function resolveAssetUrl(path: string): string {
  if (!path) return '';
  if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:') || path.startsWith('blob:')) {
    return path;
  }
  const clean = path.replace(/^\.?\//, '');
  if (typeof window !== 'undefined') {
    const pathname = window.location.pathname || '/';
    const basePath = pathname.endsWith('/') ? pathname : pathname.substring(0, pathname.lastIndexOf('/') + 1);
    return `${basePath}${clean}`;
  }
  return `./${clean}`;
}

// Logo oficial de AnestesiaPro del Dr. Carlos Leal
export const LOGO_FALLBACK_SVG = resolveAssetUrl('app_logo.svg');
export const LOGO_SHIELD_BASE64 = resolveAssetUrl('app_logo.jpg');
export const LOGO_FULL_BASE64 = resolveAssetUrl('app_logo.jpg');

