/**
 * Routes files opened from other apps:
 * - "Open with TerraPace" on a .gpx file arrives as a content:// or file:// URI.
 * - "Share → TerraPace" arrives through expo-sharing's `expo-sharing` host.
 * Everything else passes through unchanged.
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    if (/^(content|file):\/\//i.test(path)) return `/import?uri=${encodeURIComponent(path)}`;
    if (/^[a-z][a-z0-9+.-]*:\/\/expo-sharing\b/i.test(path)) return '/import?share=1';
    return path;
  } catch {
    return '/';
  }
}
