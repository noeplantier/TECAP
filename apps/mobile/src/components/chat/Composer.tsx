import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { MAX_MESSAGE_LENGTH } from '../../services/chat';
import { colors } from '../../theme';

/**
 * Message input. The text is cleared as soon as the message is handed over: an unsent message
 * stays visible in the thread with its own retry, so nothing typed is ever lost.
 */
export function Composer({
  onSend,
  disabled = false,
  placeholder = 'Écris un message…',
  suggestions,
}: {
  onSend: (text: string) => void;
  disabled?: boolean;
  placeholder?: string;
  /** Opening lines to pick from: picking one fills the field, sending stays a choice. */
  suggestions?: string[];
}) {
  const [text, setText] = useState('');
  const trimmed = text.trim();
  const canSend = !disabled && trimmed.length > 0;
  const submit = () => {
    if (!canSend) return;
    onSend(trimmed);
    setText('');
  };
  return (
    <View>
      {suggestions?.length && !text ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps='handled'
          contentContainerStyle={styles.suggestions}
          accessibilityLabel='Idées pour commencer'
        >
          {suggestions.map((line, index) => (
            <Pressable
              key={line}
              onPress={() => setText(line)}
              accessibilityRole='button'
              accessibilityHint='Remplit le message, sans l’envoyer'
              style={styles.suggestion}
              testID={`icebreaker-${index}`}
            >
              <Text style={styles.suggestionText}>✦ {line}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      <View style={styles.bar}>
        <View style={styles.inputWrap}>
          <TextInput
            value={text}
            onChangeText={setText}
            editable={!disabled}
            placeholder={placeholder}
            placeholderTextColor={colors.muted}
            multiline
            maxLength={MAX_MESSAGE_LENGTH}
            style={styles.input}
            accessibilityLabel='Message'
            testID='composer-input'
          />
          {text.length >= MAX_MESSAGE_LENGTH - 200 ? (
            <Text style={styles.counter}>
              {text.length}/{MAX_MESSAGE_LENGTH}
            </Text>
          ) : null}
        </View>
        <Pressable
          onPress={submit}
          disabled={!canSend}
          accessibilityRole='button'
          accessibilityLabel='Envoyer'
          accessibilityState={{ disabled: !canSend }}
          style={[styles.send, !canSend && styles.sendDisabled]}
        >
          <Text style={styles.sendText}>➤</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  suggestions: { gap: 8, paddingHorizontal: 12, paddingTop: 8 },
  suggestion: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.gold,
    backgroundColor: colors.goldWash,
  },
  suggestionText: { color: colors.gold, fontSize: 13, fontWeight: '600' },
  bar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    padding: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
    backgroundColor: colors.canvas,
  },
  inputWrap: { flex: 1 },
  input: {
    minHeight: 48,
    maxHeight: 132,
    backgroundColor: colors.surface,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.line,
    color: colors.text,
    paddingHorizontal: 16,
    paddingTop: 13,
    paddingBottom: 13,
    fontSize: 16,
  },
  counter: { color: colors.muted, fontSize: 12, textAlign: 'right', marginTop: 2 },
  send: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.pinkAction,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendDisabled: { opacity: 0.4 },
  sendText: { color: colors.text, fontSize: 20 },
});
