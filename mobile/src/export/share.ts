import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

/** Writes a file to the app cache and opens the system share sheet (save to Drive, email, etc.). */
export async function shareFile(fileName: string, content: string | Uint8Array, mimeType: string, dialogTitle: string): Promise<void> {
  if (Platform.OS === 'web') {
    const blob = new Blob([content as BlobPart], { type: mimeType });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    return;
  }
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this device.');
  const file = new File(Paths.cache, fileName);
  file.create({ overwrite: true });
  await file.write(content);
  await Sharing.shareAsync(file.uri, { mimeType, dialogTitle });
}
