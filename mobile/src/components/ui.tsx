import { type ReactNode, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  type TextInputProps,
  TextInput,
  type TextStyle,
  View,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePalette } from '../storage/store';
import { MIN_TOUCH, radius, space } from '../theme/tokens';
import { Icon, type IconName } from './Icon';

export function Screen({ children, scroll = true, padBottom = true }: { children: ReactNode; scroll?: boolean; padBottom?: boolean }) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const style = { padding: space.lg, paddingBottom: padBottom ? insets.bottom + space.xxl : space.lg };
  if (!scroll) return <View style={[{ flex: 1, backgroundColor: p.bg }, style]}>{children}</View>;
  return (
    <ScrollView style={{ flex: 1, backgroundColor: p.bg }} contentContainerStyle={style} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const p = usePalette();
  return (
    <View style={[{ backgroundColor: p.card, borderColor: p.border, borderWidth: 1, borderRadius: radius.lg, padding: space.lg, marginBottom: space.md }, style]}>
      {children}
    </View>
  );
}

type TextKind = 'title' | 'heading' | 'body' | 'secondary' | 'label' | 'caption';
export function T({ kind = 'body', style, children, ...rest }: { kind?: TextKind; style?: TextStyle | TextStyle[]; children: ReactNode } & React.ComponentProps<typeof Text>) {
  const p = usePalette();
  const base: Record<TextKind, TextStyle> = {
    title: { fontSize: 28, fontWeight: '800', color: p.text, letterSpacing: -0.4 },
    heading: { fontSize: 18, fontWeight: '700', color: p.text },
    body: { fontSize: 16, color: p.text, lineHeight: 22 },
    secondary: { fontSize: 15, color: p.textSecondary, lineHeight: 21 },
    label: { fontSize: 13, fontWeight: '700', color: p.muted, letterSpacing: 0.6, textTransform: 'uppercase' },
    caption: { fontSize: 13, color: p.muted, lineHeight: 18 },
  };
  return (
    <Text style={[base[kind], style as TextStyle]} {...rest}>
      {children}
    </Text>
  );
}

type ButtonKind = 'primary' | 'secondary' | 'danger' | 'ghost';
export function Button({
  title,
  onPress,
  kind = 'primary',
  icon,
  disabled,
  style,
  accessibilityHint,
}: {
  title: string;
  onPress: () => void;
  kind?: ButtonKind;
  icon?: IconName;
  disabled?: boolean;
  style?: ViewStyle;
  accessibilityHint?: string;
}) {
  const p = usePalette();
  const bg = kind === 'primary' ? p.accent : kind === 'secondary' ? p.cardAlt : 'transparent';
  const fg = kind === 'primary' ? p.onAccent : kind === 'danger' ? p.danger : kind === 'ghost' ? p.accentText : p.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      accessibilityHint={accessibilityHint}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        {
          minHeight: MIN_TOUCH + 4,
          borderRadius: radius.md,
          backgroundColor: bg,
          borderWidth: kind === 'secondary' || kind === 'danger' ? 1 : 0,
          borderColor: kind === 'danger' ? p.danger : p.border,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: space.sm,
          paddingHorizontal: space.lg,
          opacity: disabled ? 0.45 : pressed ? 0.75 : 1,
        },
        style,
      ]}
    >
      {icon && <Icon name={icon} color={fg} size={20} />}
      <Text style={{ color: fg, fontSize: 16, fontWeight: '700' }}>{title}</Text>
    </Pressable>
  );
}

export function IconButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const p = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => ({ minWidth: MIN_TOUCH, minHeight: MIN_TOUCH - 4, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
    >
      <Icon name={icon} color={p.text} size={24} />
    </Pressable>
  );
}

export function Segmented<V extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: V; label: string }[];
  value: V;
  onChange: (v: V) => void;
  label: string;
}) {
  const p = usePalette();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: 'row', backgroundColor: p.cardAlt, borderRadius: radius.md, padding: 3, gap: 3 }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            style={{ flex: 1, minHeight: MIN_TOUCH - 6, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? p.accent : 'transparent', paddingHorizontal: 6 }}
          >
            <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.4} style={{ color: on ? p.onAccent : p.textSecondary, fontWeight: '700', fontSize: 15 }}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const p = usePalette();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={{
        minHeight: MIN_TOUCH - 6,
        paddingHorizontal: space.lg,
        borderRadius: radius.pill,
        borderWidth: 1,
        borderColor: selected ? p.accent : p.border,
        backgroundColor: selected ? p.accent : p.card,
        justifyContent: 'center',
      }}
    >
      <Text style={{ color: selected ? p.onAccent : p.text, fontWeight: '700', fontSize: 15 }}>{label}</Text>
    </Pressable>
  );
}

/** Text field that edits a number. Keeps the user's partial text ("4.", "") while typing. */
export function NumberField({
  label,
  value,
  onChange,
  unit,
  decimals = 1,
  placeholder,
  error,
  integer,
  allowNegative,
  style,
}: {
  label: string;
  value: number | null;
  onChange: (v: number | null) => void;
  unit?: string;
  decimals?: number;
  placeholder?: string;
  error?: string | null;
  integer?: boolean;
  allowNegative?: boolean;
  style?: ViewStyle;
}) {
  const p = usePalette();
  const fmt = (v: number | null) => (v == null ? '' : String(integer ? Math.round(v) : +v.toFixed(decimals)));
  const [text, setText] = useState(() => fmt(value));
  const [lastValue, setLastValue] = useState(value);
  // When the value changes from outside (not from typing), show the new value.
  if (value !== lastValue) {
    setLastValue(value);
    const parsed = parseNum(text);
    const matches = value == null ? parsed == null : parsed != null && Math.abs(parsed - value) <= 10 ** -(decimals + 1);
    if (!matches) setText(fmt(value));
  }
  const keyboardType: TextInputProps['keyboardType'] = integer ? 'number-pad' : allowNegative ? 'numbers-and-punctuation' : 'decimal-pad';
  return (
    <View style={[{ marginBottom: space.md, flex: 1 }, style]}>
      <Text style={{ color: p.textSecondary, fontSize: 14, fontWeight: '600', marginBottom: 6 }}>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: p.cardAlt, borderRadius: radius.sm, borderWidth: 1, borderColor: error ? p.danger : p.border, minHeight: MIN_TOUCH }}>
        <TextInput
          accessibilityLabel={unit ? `${label} in ${unit}` : label}
          value={text}
          onChangeText={(t) => {
            setText(t);
            onChange(parseNum(t));
          }}
          keyboardType={keyboardType}
          placeholder={placeholder}
          placeholderTextColor={p.muted}
          style={{ flex: 1, minWidth: 0, color: p.text, fontSize: 18, fontWeight: '600', paddingHorizontal: space.md, paddingVertical: 10, fontVariant: ['tabular-nums'] }}
        />
        {unit ? <Text style={{ color: p.muted, fontSize: 15, paddingRight: space.md }}>{unit}</Text> : null}
      </View>
      {error ? <Text style={{ color: p.danger, fontSize: 13, marginTop: 4 }}>{error}</Text> : null}
    </View>
  );
}

export function parseNum(t: string): number | null {
  const s = t.trim().replace(',', '.').replace('−', '-');
  if (s === '' || s === '-' || s === '.') return null;
  const v = Number(s);
  return Number.isFinite(v) ? v : null;
}

export function Banner({ kind = 'warn', title, children }: { kind?: 'warn' | 'info'; title?: string; children: ReactNode }) {
  const p = usePalette();
  return (
    <View
      accessibilityRole="alert"
      style={{ flexDirection: 'row', gap: space.sm, backgroundColor: kind === 'warn' ? p.warnBg : p.cardAlt, borderRadius: radius.md, padding: space.md, marginBottom: space.md }}
    >
      <Icon name={kind === 'warn' ? 'warning' : 'info'} color={kind === 'warn' ? p.warnText : p.textSecondary} size={20} />
      <View style={{ flex: 1 }}>
        {title ? <Text style={{ color: kind === 'warn' ? p.warnText : p.text, fontWeight: '700', fontSize: 15, marginBottom: 2 }}>{title}</Text> : null}
        <Text style={{ color: kind === 'warn' ? p.warnText : p.textSecondary, fontSize: 14, lineHeight: 20 }}>{children}</Text>
      </View>
    </View>
  );
}

export function EmptyState({ icon, title, body, action }: { icon: IconName; title: string; body: string; action?: ReactNode }) {
  const p = usePalette();
  return (
    <View style={{ alignItems: 'center', paddingVertical: space.xxl, paddingHorizontal: space.lg }}>
      <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: p.cardAlt, alignItems: 'center', justifyContent: 'center', marginBottom: space.lg }}>
        <Icon name={icon} color={p.accentText} size={34} />
      </View>
      <T kind="heading" style={{ textAlign: 'center', marginBottom: space.sm }}>
        {title}
      </T>
      <T kind="secondary" style={{ textAlign: 'center', marginBottom: space.xl }}>
        {body}
      </T>
      {action}
    </View>
  );
}

export function Row({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[styles.row, style]}>{children}</View>;
}

export function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  const p = usePalette();
  return (
    <View style={{ flex: 1 }} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={{ color: color ?? p.text, fontSize: 20, fontWeight: '800', fontVariant: ['tabular-nums'] }} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.5}>
        {value}
      </Text>
      <Text style={{ color: p.muted, fontSize: 13, marginTop: 2 }}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: space.sm } });
