import type { DocumentPickerAsset } from 'expo-document-picker';
import { File } from 'expo-file-system';
import { readAsStringAsync } from 'expo-file-system/legacy';
import { Platform } from 'react-native';

/**
 * Reads a picked document as text. Android pickers can hand back file:// or content://
 * URIs depending on the source app (Downloads, Gmail, Drive), so try each reader in turn.
 */
export async function readPickedText(asset: DocumentPickerAsset): Promise<string> {
  if (Platform.OS === 'web' && asset.file) return asset.file.text();
  const attempts: [string, () => Promise<string>][] = [
    ['File', () => new File(asset.uri).text()],
    ['legacy', () => readAsStringAsync(asset.uri)],
    ['fetch', async () => (await fetch(asset.uri)).text()],
  ];
  const errors: string[] = [];
  for (const [name, read] of attempts) {
    try {
      const text = await read();
      if (typeof text === 'string' && text.length > 0) return text;
      errors.push(`${name}: empty`);
    } catch (e) {
      errors.push(`${name}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  throw new Error(`Could not read ${asset.name ?? 'file'} (${asset.uri.slice(0, 60)}…) — ${errors.join(' | ')}`);
}
