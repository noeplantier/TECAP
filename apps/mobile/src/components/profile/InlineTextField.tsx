import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { validateField, type EditableField } from '../../lib/profileFields';
import { useProfileDrafts } from '../../state/useProfileDrafts';
import { colors, radius } from '../../theme';

/**
 * A profile text field edited in place. What is typed is kept as a draft until the server has
 * confirmed the save: a network failure, a trip to another screen or a retry never loses it, and
 * the field says plainly that the change was not saved.
 */
export function InlineTextField({
  field,
  label,
  value,
  multiline = false,
  maxLength,
  placeholder,
  disabled = false,
  onSave,
}: {
  field: EditableField;
  label: string;
  value: string;
  multiline?: boolean;
  maxLength: number;
  placeholder?: string;
  disabled?: boolean;
  /** Must resolve only once the change is really saved, and reject otherwise. */
  onSave: (value: string) => Promise<void>;
}) {
  const draft = useProfileDrafts((state) => state.drafts[field]);
  const setDraft = useProfileDrafts((state) => state.setDraft);
  const clearDraft = useProfileDrafts((state) => state.clearDraft);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const editing = draft !== undefined;
  const unsaved = editing && draft.trim() !== value.trim();

  const save = async () => {
    if (!editing || saving) return;
    const problem = validateField(field, draft);
    if (problem) {
      setError(problem);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave(draft.trim());
      clearDraft(field);
    } catch (failure) {
      // Keep the draft: the person can retry without retyping.
      setError(failure instanceof Error ? failure.message : 'Enregistrement impossible.');
    } finally {
      setSaving(false);
    }
  };

  if (!editing)
    return (
      <View style={styles.row}>
        <View style={styles.copy}>
          <Text style={styles.label}>{label}</Text>
          <Text style={[styles.value, !value && styles.empty]}>{value || 'À renseigner'}</Text>
        </View>
        <Pressable
          accessibilityRole='button'
          accessibilityLabel={`Modifier ${label.toLocaleLowerCase('fr-FR')}`}
          disabled={disabled}
          onPress={() => {
            setError(null);
            setDraft(field, value);
          }}
          style={[styles.edit, disabled && styles.disabled]}
        >
          <Text style={styles.editText}>Modifier</Text>
        </Pressable>
      </View>
    );

  return (
    <View style={styles.editor} testID={`field-${field}`}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        autoFocus
        value={draft}
        onChangeText={(text) => {
          setError(null);
          setDraft(field, text);
        }}
        editable={!saving}
        multiline={multiline}
        maxLength={maxLength}
        placeholder={placeholder ?? label}
        placeholderTextColor={colors.muted}
        style={[styles.input, multiline && styles.multiline]}
        accessibilityLabel={label}
      />
      <View style={styles.meta}>
        {unsaved && !saving ? (
          <Text style={styles.unsaved}>Brouillon non enregistré</Text>
        ) : (
          <View />
        )}
        {multiline ? (
          <Text style={styles.counter}>
            {draft.length}/{maxLength}
          </Text>
        ) : null}
      </View>
      {error ? (
        <Text style={styles.error} accessibilityRole='alert'>
          {error}
        </Text>
      ) : null}
      <View style={styles.actions}>
        <Pressable
          onPress={() => {
            clearDraft(field);
            setError(null);
          }}
          disabled={saving}
          accessibilityRole='button'
          style={styles.cancel}
        >
          <Text style={styles.cancelText}>Annuler</Text>
        </Pressable>
        <Pressable
          onPress={() => void save()}
          disabled={saving}
          accessibilityRole='button'
          style={[styles.save, saving && styles.disabled]}
        >
          <Text style={styles.saveText}>
            {saving ? 'Enregistrement…' : error ? 'Réessayer' : 'Enregistrer'}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 60,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
  },
  copy: { flex: 1 },
  label: { color: colors.mutedStrong, fontSize: 13, fontWeight: '700' },
  value: { color: colors.text, fontSize: 16, marginTop: 3, lineHeight: 22 },
  empty: { color: colors.muted },
  edit: { minHeight: 44, minWidth: 44, justifyContent: 'center', paddingHorizontal: 6 },
  editText: { color: colors.pinkLight, fontWeight: '800', fontSize: 14 },
  editor: {
    paddingVertical: 10,
    gap: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
  },
  input: {
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.pink,
    backgroundColor: colors.surface,
    color: colors.text,
    paddingHorizontal: 14,
    fontSize: 16,
  },
  multiline: { minHeight: 110, paddingTop: 12, textAlignVertical: 'top' },
  meta: { flexDirection: 'row', justifyContent: 'space-between' },
  unsaved: { color: colors.goldLight, fontSize: 12, fontWeight: '700' },
  counter: { color: colors.muted, fontSize: 12 },
  error: { color: colors.danger, fontSize: 13, lineHeight: 18 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 4 },
  cancel: {
    flex: 1,
    minHeight: 48,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.lineBright,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: { color: colors.text, fontWeight: '700', fontSize: 15 },
  save: {
    flex: 1,
    minHeight: 48,
    borderRadius: radius.pill,
    backgroundColor: colors.pink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveText: { color: colors.text, fontWeight: '900', fontSize: 15 },
  disabled: { opacity: 0.55 },
});
