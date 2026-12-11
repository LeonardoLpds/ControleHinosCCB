import { useState } from 'react';
import type { ReactNode } from 'react';
import type { SongKind } from '@/domain/song';
import type { Result } from '@/data/client';
import { markForRehearsal } from '@/data/rehearsal';
import { BottomSheet } from '@/components/bottom-sheet';
import { Button, Notice, TextField } from '@/components/kit';
import { Text } from '@/components/ui/typography';
import { validateRehearsalReason } from './reason';

/**
 * Single owner of the "mark for rehearsal" flow: target, reason, error,
 * saving state, validation, command and sheet. Launch, history and rehearsal
 * consume this module instead of keeping their own copy.
 */

export type MarkForRehearsalTarget = {
  kind: SongKind;
  number: number;
  /** Existing execution linked to the item; omitted for a manual item. */
  performanceId?: string | null;
};

/** Screen-specific command runner (the session or feature `run` helper). */
export type MarkForRehearsalRunner = (
  command: () => Promise<Result<string>>,
  success: string,
) => Promise<boolean>;

export type UseMarkForRehearsalOptions<T extends MarkForRehearsalTarget> = {
  /** Runs the command through the screen's busy/message/refresh pipeline. */
  run?: MarkForRehearsalRunner;
  /** Success message handed to `run`; ignored without `run`. */
  successMessage?: (target: T) => string;
  /** Screen-specific work after a successful mark (focus, clear fields...). */
  onSuccess?: (target: T) => void;
};

export type MarkForRehearsalFlow = {
  target: MarkForRehearsalTarget | null;
  reason: string;
  error: string;
  saving: boolean;
  close: () => void;
  changeReason: (text: string) => void;
  submit: () => void | Promise<void>;
};

export function useMarkForRehearsal<T extends MarkForRehearsalTarget = MarkForRehearsalTarget>(
  options: UseMarkForRehearsalOptions<T> = {},
) {
  const [target, setTarget] = useState<T | null>(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  function open(next: T) {
    setTarget(next);
    setReason('');
    setError('');
  }

  function close() {
    setTarget(null);
    setReason('');
    setError('');
  }

  function changeReason(text: string) {
    setReason(text);
    setError('');
  }

  function reportError(message: string) {
    setError(message);
  }

  function clearError() {
    setError('');
  }

  async function submit(override?: T) {
    const current = override ?? target;
    if (!current) return;
    const validation = validateRehearsalReason(reason);
    if (!validation.ok) {
      setError(validation.error);
      return;
    }

    const command = () => markForRehearsal(
      current.kind,
      current.number,
      validation.reason,
      current.performanceId ?? null,
    );

    setSaving(true);
    setError('');
    try {
      const saved = options.run
        ? await options.run(command, options.successMessage?.(current) ?? '')
        : await command().then((result) => {
          if (result.ok) return true;
          setError(result.error.message);
          return false;
        });
      if (!saved) return;
      close();
      options.onSuccess?.(current);
    } finally {
      setSaving(false);
    }
  }

  return {
    target,
    reason,
    error,
    saving,
    open,
    close,
    changeReason,
    reportError,
    clearError,
    submit,
  };
}

export type MarkForRehearsalSheetProps = {
  flow: MarkForRehearsalFlow;
  title: string;
  testID: string;
  reasonTestID: string;
  errorTestID: string;
  saveTestID: string;
  /** Content rendered above the reason field (target summary, extra fields). */
  children?: ReactNode;
  /** Rehearsal shows the error as a `Notice`; launch/history as plain text. */
  errorVariant?: 'text' | 'notice';
  saveLabel?: string;
  /** Overrides the save action when the screen validates extra fields first. */
  onSubmit?: () => void;
};

/** Sheet shell for the flow; each screen passes only its copy and test IDs. */
export function MarkForRehearsalSheet({
  flow,
  title,
  testID,
  reasonTestID,
  errorTestID,
  saveTestID,
  children,
  errorVariant = 'text',
  saveLabel = 'Salvar',
  onSubmit,
}: MarkForRehearsalSheetProps) {
  return (
    <BottomSheet visible={flow.target !== null} onClose={flow.close} title={title} testID={testID}>
      {children}
      <TextField
        label="Motivo"
        testID={reasonTestID}
        value={flow.reason}
        onChangeText={flow.changeReason}
        placeholder="Ex.: andamento lento na 2ª estrofe"
        multiline
      />
      {flow.error
        ? errorVariant === 'notice'
          ? <Notice variant="danger" testID={errorTestID}>{flow.error}</Notice>
          : <Text accessibilityRole="alert" testID={errorTestID} className="text-danger text-[14px]">{flow.error}</Text>
        : null}
      <Button label={saveLabel} testID={saveTestID} onPress={onSubmit ?? (() => void flow.submit())} />
    </BottomSheet>
  );
}
