import { isAxiosError } from 'axios';
import {
  BottomSheetBackdrop,
  type BottomSheetBackdropProps,
  BottomSheetModal,
  BottomSheetScrollView,
  type BottomSheetScrollViewMethods,
  BottomSheetTextInput,
  BottomSheetView,
} from '@gorhom/bottom-sheet';
import { forwardRef, useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { sendChatMessage } from '@/api/ai';
import { Icon } from '@/components/Icon';
import { colors, fontFamily, radii, shadows, spacing, type } from '@/theme';
import type { ChatMessage } from '@/types';

let messageIdCounter = 0;
function nextMessageId() {
  messageIdCounter += 1;
  return `msg-${messageIdCounter}`;
}

export const AiAssistantSheet = forwardRef<BottomSheetModal>((_props, ref) => {
  const { t } = useTranslation();
  const scrollRef = useRef<BottomSheetScrollViewMethods>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);

  const renderBackdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} pressBehavior="close" />
    ),
    [],
  );

  async function handleSend() {
    const text = input.trim();
    if (!text || isSending) {
      return;
    }

    setInput('');
    setMessages((prev) => [...prev, { id: nextMessageId(), role: 'USER', content: text }]);
    setIsSending(true);
    requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));

    try {
      const reply = await sendChatMessage(text);
      setMessages((prev) => [...prev, { id: nextMessageId(), role: 'ASSISTANT', content: reply }]);
    } catch (err) {
      // AI_KEY_MISSING: the server has no Anthropic key, so the assistant is off.
      const code = isAxiosError<{ code?: string }>(err)
        ? err.response?.data?.code
        : undefined;
      setMessages((prev) => [
        ...prev,
        {
          id: nextMessageId(),
          role: 'ASSISTANT',
          content: t(code === 'AI_KEY_MISSING' ? 'ai.notConfigured' : 'common.somethingWentWrong'),
        },
      ]);
    } finally {
      setIsSending(false);
      requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
    }
  }

  return (
    <BottomSheetModal
      ref={ref}
      snapPoints={['75%']}
      enablePanDownToClose
      keyboardBehavior="extend"
      keyboardBlurBehavior="restore"
      backdropComponent={renderBackdrop}
      backgroundStyle={styles.sheetBackground}
      handleIndicatorStyle={styles.handleIndicator}
    >
      <BottomSheetView style={styles.container}>
        <View style={styles.header}>
          <View style={styles.avatar}>
            <Icon name="sparkle" size={22} color={colors.white} />
          </View>
          <Text style={styles.greeting}>{t('ai.greeting')}</Text>
        </View>

        <BottomSheetScrollView
          ref={scrollRef}
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
        >
          <View style={styles.introBubble}>
            <Text style={styles.introText}>{t('ai.intro')}</Text>
          </View>

          {messages.map((message) => (
            <View
              key={message.id}
              style={[
                styles.bubble,
                message.role === 'USER' ? styles.bubbleUser : styles.bubbleAssistant,
              ]}
            >
              <Text
                style={[
                  styles.bubbleText,
                  message.role === 'USER' ? styles.bubbleTextUser : styles.bubbleTextAssistant,
                ]}
              >
                {message.content}
              </Text>
            </View>
          ))}

          {isSending ? <ActivityIndicator style={styles.typingIndicator} color={colors.primary} /> : null}
        </BottomSheetScrollView>

        <View style={styles.inputRow}>
          <BottomSheetTextInput
            value={input}
            onChangeText={setInput}
            placeholder={t('ai.placeholder')}
            placeholderTextColor={colors.inkFaint}
            style={styles.input}
            multiline
          />
          <Pressable
            onPress={handleSend}
            disabled={!input.trim() || isSending}
            accessibilityRole="button"
            accessibilityLabel={t('ai.send')}
            style={[styles.sendButton, (!input.trim() || isSending) && styles.sendButtonDisabled]}
          >
            <Icon name="arrow-left" size={22} color={colors.white} />
          </Pressable>
        </View>
      </BottomSheetView>
    </BottomSheetModal>
  );
});

AiAssistantSheet.displayName = 'AiAssistantSheet';

const styles = StyleSheet.create({
  sheetBackground: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
  },
  handleIndicator: {
    backgroundColor: colors.line,
    width: 40,
    height: 5,
  },
  container: {
    flex: 1,
    paddingHorizontal: spacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingBottom: spacing.md,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  greeting: {
    ...type.h2,
    color: colors.ink,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    gap: 10,
    paddingBottom: spacing.md,
  },
  introBubble: {
    backgroundColor: colors.primarySoft,
    borderRadius: radii.md,
    borderTopLeftRadius: 6,
    padding: 14,
  },
  introText: {
    ...type.body,
    color: colors.primaryDark,
  },
  bubble: {
    maxWidth: '85%',
    borderRadius: radii.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  bubbleUser: {
    alignSelf: 'flex-end',
    backgroundColor: colors.primary,
    borderTopRightRadius: 6,
  },
  bubbleAssistant: {
    alignSelf: 'flex-start',
    backgroundColor: colors.bg,
    borderTopLeftRadius: 6,
  },
  bubbleText: {
    ...type.body,
  },
  bubbleTextUser: {
    color: colors.white,
  },
  bubbleTextAssistant: {
    color: colors.ink,
  },
  typingIndicator: {
    alignSelf: 'flex-start',
    marginTop: 4,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
    paddingVertical: spacing.md,
  },
  input: {
    flex: 1,
    minHeight: 48,
    maxHeight: 110,
    borderRadius: radii.md,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontFamily: fontFamily.semiBold,
    fontSize: 16,
    color: colors.ink,
  },
  sendButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    // The arrow icon points left; flip it so it reads as "send".
    transform: [{ scaleX: -1 }],
    ...shadows.primaryButton,
  },
  sendButtonDisabled: {
    opacity: 0.4,
  },
});
