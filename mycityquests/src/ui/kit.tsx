import Ionicons from '@expo/vector-icons/Ionicons';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput,
  type TextInputProps, type TextProps, View, type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, F, GUTTER } from './theme';

const type = StyleSheet.create({
  title: { fontFamily: F.heavy, fontSize: 36, lineHeight: 38, color: C.ink },
  heading: { fontFamily: F.head, fontSize: 25, lineHeight: 29, color: C.ink },
  item: { fontFamily: F.head, fontSize: 21, lineHeight: 24, color: C.ink },
  body: { fontSize: 16, lineHeight: 23, color: C.ink },
  small: { fontSize: 14, lineHeight: 20, color: C.soft },
  label: { fontSize: 16, lineHeight: 22, fontWeight: '600', color: C.ink },
});
export function T({ kind = 'body', color, style, ...rest }: TextProps & { kind?: keyof typeof type; color?: string }) {
  const heading = kind === 'title' || kind === 'heading';
  return <Text accessibilityRole={heading ? 'header' : undefined} style={[type[kind], color ? { color } : null, style]} {...rest} />;
}

export function Screen({ children, footer, top = false, style }: {
  children: ReactNode; footer?: ReactNode; /** Pad for the status bar when the screen has no header. */ top?: boolean; style?: ViewStyle;
}) {
  const inset = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={s.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={top ? 0 : 90}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[s.column, { padding: GUTTER, gap: 16, paddingBottom: 32 }, top && { paddingTop: inset.top + GUTTER }, style]}>
        {children}
      </ScrollView>
      {footer ? <View style={[s.footer, { paddingBottom: Math.max(inset.bottom, 14) }]}><View style={[s.column, { gap: 8 }]}>{footer}</View></View> : null}
    </KeyboardAvoidingView>
  );
}

type ButtonKind = 'primary' | 'plain' | 'danger';
export function Button({ label, onPress, kind = 'primary', busy, disabled }: {
  label: string; onPress: () => void; kind?: ButtonKind; busy?: boolean; disabled?: boolean;
}) {
  const off = busy || disabled;
  return (
    <Pressable
      accessibilityRole="button" accessibilityState={{ disabled: !!off, busy: !!busy }} disabled={off} onPress={onPress}
      style={({ pressed }) => [s.button, kind === 'primary' ? s.primary : s.outline, (pressed || off) && { opacity: 0.6 }]}>
      {busy ? <ActivityIndicator color={C.ink} /> : <T kind="label" color={kind === 'danger' ? C.brick : C.ink}>{label}</T>}
    </Pressable>
  );
}

/** Asks once more in place before doing something that is hard to undo. */
export function ConfirmButton({ label, confirm, onPress, busy }: { label: string; confirm: string; onPress: () => void; busy?: boolean }) {
  const [asked, setAsked] = useState(false);
  useEffect(() => {
    if (!asked) return;
    const t = setTimeout(() => setAsked(false), 5000);
    return () => clearTimeout(t);
  }, [asked]);
  return <Button kind="danger" busy={busy} label={asked ? confirm : label} onPress={() => (asked ? onPress() : setAsked(true))} />;
}

export function Field({ label, hint, ...rest }: TextInputProps & { label: string; hint?: string }) {
  return (
    <View style={{ gap: 6 }}>
      <T kind="label">{label}</T>
      <TextInput accessibilityLabel={label} placeholderTextColor={C.soft} style={[s.input, rest.multiline && { minHeight: 96, textAlignVertical: 'top' }]} {...rest} />
      {hint ? <T kind="small">{hint}</T> : null}
    </View>
  );
}

/** One selectable option. `multi` makes it a checkbox rather than a radio button. */
export function Option({ label, detail, selected, onPress, multi }: {
  label: string; detail?: string; selected: boolean; onPress: () => void; multi?: boolean;
}) {
  const icon = multi ? (selected ? 'checkbox' : 'square-outline') : selected ? 'radio-button-on' : 'radio-button-off';
  return (
    <Pressable
      accessibilityRole={multi ? 'checkbox' : 'radio'} accessibilityState={{ checked: selected }} aria-checked={selected}
      accessibilityLabel={detail ? `${label}. ${detail}` : label} onPress={onPress}
      style={({ pressed }) => [s.option, pressed && { opacity: 0.6 }]}>
      <Ionicons name={icon} size={24} color={selected ? C.bridge : C.soft} />
      <View style={{ flex: 1 }}>
        <T kind={detail ? 'label' : 'body'}>{label}</T>
        {detail ? <T kind="small">{detail}</T> : null}
      </View>
    </Pressable>
  );
}

export function LinkRow({ label, detail, icon, onPress }: {
  label: string; detail?: string; icon: keyof typeof Ionicons.glyphMap; onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s.option, pressed && { opacity: 0.6 }]}>
      <Ionicons name={icon} size={22} color={C.bridge} />
      <View style={{ flex: 1 }}>
        <T kind="label">{label}</T>
        {detail ? <T kind="small">{detail}</T> : null}
      </View>
      <Ionicons name="chevron-forward" size={18} color={C.soft} />
    </Pressable>
  );
}

export function Notice({ children, bad }: { children: ReactNode; bad?: boolean }) {
  return (
    <View accessibilityLiveRegion="polite" style={[s.notice, { backgroundColor: bad ? C.brickPale : C.riverPale }]}>
      <T color={bad ? C.brick : C.ink}>{children}</T>
    </View>
  );
}

export function Loading({ label = 'Loading' }: { label?: string }) {
  return <View style={s.centre}><ActivityIndicator color={C.bridge} size="large" accessibilityLabel={label} /></View>;
}

/** Runs one server action at a time and keeps its error on screen until the next try. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const running = useRef(false);
  const run = useCallback(async (job: () => Promise<unknown>): Promise<boolean> => {
    if (running.current) return false;
    running.current = true;
    setBusy(true);
    setError('');
    try {
      await job();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Try again.');
      return false;
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, []);
  return { busy, error, run };
}

const s = StyleSheet.create({
  fill: { flex: 1, backgroundColor: C.ground },
  column: { width: '100%', maxWidth: 620, alignSelf: 'center' },
  footer: { borderTopWidth: 1, borderColor: C.line, backgroundColor: C.ground, paddingHorizontal: GUTTER, paddingTop: 14 },
  button: { minHeight: 52, borderRadius: 8, paddingHorizontal: 18, paddingVertical: 12, alignItems: 'center', justifyContent: 'center' },
  primary: { backgroundColor: C.metro },
  outline: { borderWidth: 1.5, borderColor: C.line },
  input: { borderWidth: 1.5, borderColor: C.soft, borderRadius: 8, minHeight: 50, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: C.ink },
  option: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 52, paddingVertical: 8 },
  notice: { borderRadius: 8, padding: 14 },
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: C.ground },
});
