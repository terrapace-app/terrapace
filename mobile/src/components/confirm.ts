import { Alert, Platform } from 'react-native';

/** Two-button confirmation that also works on web (Alert.alert is a no-op there). */
export function confirmAction({
  title,
  message,
  confirmText,
  destructive,
  cancelText = 'Cancel',
  onConfirm,
}: {
  title: string;
  message: string;
  confirmText: string;
  destructive?: boolean;
  cancelText?: string;
  onConfirm: () => void;
}) {
  if (Platform.OS === 'web') {
    if (globalThis.confirm?.(`${title}\n\n${message}`)) onConfirm();
    return;
  }
  Alert.alert(title, message, [
    { text: cancelText, style: 'cancel' },
    { text: confirmText, style: destructive ? 'destructive' : 'default', onPress: onConfirm },
  ]);
}
