import { redirectSystemPath } from '../app/+native-intent';

describe('incoming GPX routing', () => {
  it('routes "Open with" content:// and file:// URIs to the importer', () => {
    expect(redirectSystemPath({ path: 'content://com.android.providers.downloads/document/42', initial: true })).toBe(
      `/import?uri=${encodeURIComponent('content://com.android.providers.downloads/document/42')}`,
    );
    expect(redirectSystemPath({ path: 'file:///sdcard/Download/run.gpx', initial: false })).toMatch(/^\/import\?uri=/);
  });
  it('routes shares from expo-sharing to the importer', () => {
    expect(redirectSystemPath({ path: 'terrapace://expo-sharing', initial: true })).toBe('/import?share=1');
  });
  it('leaves normal deep links alone', () => {
    expect(redirectSystemPath({ path: '/plan/abc', initial: true })).toBe('/plan/abc');
    expect(redirectSystemPath({ path: 'terrapace://settings', initial: false })).toBe('terrapace://settings');
  });
});
