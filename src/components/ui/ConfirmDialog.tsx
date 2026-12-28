import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radii, spacing, typography } from '../../theme/tokens';

export interface ConfirmOptions {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  secondaryActionLabel?: string;
}

export type ConfirmChoiceResult = 'confirm' | 'secondary' | 'cancel';

interface ConfirmDialogProps extends ConfirmOptions {
  visible: boolean;
  onConfirm: () => void;
  onSecondary?: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel = 'Conferma',
  cancelLabel = 'Annulla',
  destructive = false,
  secondaryActionLabel,
  onConfirm,
  onSecondary,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} />
        <View style={styles.card}>
          <Text style={styles.title}>{title}</Text>
          {message ? <Text style={styles.message}>{message}</Text> : null}

          {secondaryActionLabel && onSecondary ? (
            <Pressable
              onPress={onSecondary}
              style={({ pressed }) => [styles.secondaryFullBtn, pressed && { opacity: 0.78 }]}
            >
              <Text style={styles.secondaryFullTxt}>{secondaryActionLabel}</Text>
            </Pressable>
          ) : null}

          <View style={styles.btnRow}>
            <Pressable
              onPress={onCancel}
              style={({ pressed }) => [styles.btn, styles.cancelBtn, pressed && { opacity: 0.78 }]}
            >
              <Text style={styles.cancelTxt}>{cancelLabel}</Text>
            </Pressable>
            <Pressable
              onPress={onConfirm}
              style={({ pressed }) => [
                styles.btn,
                destructive ? styles.destructiveBtn : styles.confirmBtn,
                pressed && { opacity: 0.82 },
              ]}
            >
              <Text style={destructive ? styles.destructiveTxt : styles.confirmTxt}>
                {confirmLabel}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

interface ConfirmContextValue {
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  confirmChoice: (options: ConfirmOptions) => Promise<ConfirmChoiceResult>;
}

const ConfirmContext = createContext<ConfirmContextValue>({
  confirm: async () => false,
  confirmChoice: async () => 'cancel',
});

export function useConfirm(): ConfirmContextValue {
  return useContext(ConfirmContext);
}

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [options, setOptions] = useState<ConfirmOptions | null>(null);
  const resolverRef = useRef<((res: ConfirmChoiceResult) => void) | null>(null);

  const settle = useCallback((result: ConfirmChoiceResult) => {
    setOptions(null);
    const resolve = resolverRef.current;
    resolverRef.current = null;
    if (resolve) resolve(result);
  }, []);

  const confirmChoice = useCallback((opts: ConfirmOptions) => {
    return new Promise<ConfirmChoiceResult>((resolve) => {
      resolverRef.current = resolve;
      setOptions(opts);
    });
  }, []);

  const confirm = useCallback(
    async (opts: ConfirmOptions) => {
      const res = await confirmChoice(opts);
      return res === 'confirm';
    },
    [confirmChoice]
  );

  return (
    <ConfirmContext.Provider value={{ confirm, confirmChoice }}>
      {children}
      <ConfirmDialog
        visible={options != null}
        title={options?.title ?? ''}
        message={options?.message}
        confirmLabel={options?.confirmLabel}
        cancelLabel={options?.cancelLabel}
        destructive={options?.destructive}
        secondaryActionLabel={options?.secondaryActionLabel}
        onConfirm={() => settle('confirm')}
        onSecondary={options?.secondaryActionLabel ? () => settle('secondary') : undefined}
        onCancel={() => settle('cancel')}
      />
    </ConfirmContext.Provider>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#15181E',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#262B35',
    padding: spacing.xl,
    gap: spacing.md,
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 14,
  },
  title: {
    ...typography.title,
    fontSize: 19,
  },
  message: {
    fontSize: 14,
    lineHeight: 20,
    color: colors.textSecondary,
  },
  secondaryFullBtn: {
    minHeight: 44,
    borderRadius: radii.control,
    backgroundColor: colors.secondaryMuted,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  secondaryFullTxt: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.secondary,
  },
  btnRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: 4,
  },
  btn: {
    flex: 1,
    minHeight: 46,
    borderRadius: radii.control,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  cancelBtn: {
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  cancelTxt: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  confirmBtn: {
    backgroundColor: colors.accent,
  },
  confirmTxt: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.onAccent,
  },
  destructiveBtn: {
    backgroundColor: colors.danger,
  },
  destructiveTxt: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
