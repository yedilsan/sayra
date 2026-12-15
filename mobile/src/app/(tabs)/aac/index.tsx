import { Image } from 'expo-image';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  type LayoutChangeEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { AacCategoryChip } from '@/components/AacCategoryChip';
import { AAC_TILE_ROW_HEIGHT, AacTile } from '@/components/AacTile';
import { Icon } from '@/components/Icon';
import { useAacCategories, useAacCategoryCards, useAacCoreCards } from '@/hooks/useAac';
import { useSpeak } from '@/hooks/useSpeak';
import { useAuthStore } from '@/store/auth-store';
import { colors, radii, spacing, type } from '@/theme';
import type { AacCard } from '@/types';
import { getKidColor } from '@/utils/kid-color';
import { pickLocalized } from '@/utils/localized';

interface StripWord {
  key: string;
  label: string;
  imageUrl: string;
  colorKey: string;
}

const MAX_ROWS = 4;
const MIN_ROWS = 1;
const ROW_GAP = 12;
const CAROUSEL_PADDING_Y = spacing.sm;

function chunkIntoColumns<T>(items: T[], rows: number): T[][] {
  const columns: T[][] = [];
  for (let i = 0; i < items.length; i += rows) {
    columns.push(items.slice(i, i + rows));
  }
  return columns;
}

/**
 * The carousel is a horizontal strip of fixed-height rows, so on short screens four rows
 * would overflow and push the category row off-screen. Fit as many rows as the measured
 * space allows instead — fewer rows just means more columns to scroll through, and every
 * tile stays reachable.
 */
function rowsThatFit(measuredHeight: number): number {
  // onLayout reports the zone's border box, so drop its own padding first — counting
  // that as usable space is what lets an extra row in and clips the labels off it.
  const usable = measuredHeight - CAROUSEL_PADDING_Y * 2;
  const rows = Math.floor((usable + ROW_GAP) / (AAC_TILE_ROW_HEIGHT + ROW_GAP));
  return Math.max(MIN_ROWS, Math.min(MAX_ROWS, rows));
}

export default function AacScreen() {
  const { t } = useTranslation();
  const lang = useAuthStore((state) => state.user?.language ?? 'EN');
  const { speak, isSpeaking } = useSpeak();

  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [strip, setStrip] = useState<StripWord[]>([]);
  const [carouselHeight, setCarouselHeight] = useState<number | null>(null);

  const categoriesQuery = useAacCategories();
  const coreCardsQuery = useAacCoreCards();
  const categoryCardsQuery = useAacCategoryCards(selectedCategoryId);

  const tiles: AacCard[] = selectedCategoryId ? categoryCardsQuery.data ?? [] : coreCardsQuery.data ?? [];
  const isLoadingTiles = selectedCategoryId ? categoryCardsQuery.isPending : coreCardsQuery.isPending;
  const rows = carouselHeight === null ? MAX_ROWS : rowsThatFit(carouselHeight);
  const columns = useMemo(() => chunkIntoColumns(tiles, rows), [tiles, rows]);

  function handleCarouselLayout(event: LayoutChangeEvent) {
    setCarouselHeight(event.nativeEvent.layout.height);
  }

  function handleSelectCategory(categoryId: string) {
    setSelectedCategoryId((current) => (current === categoryId ? null : categoryId));
  }

  function handleTapTile(card: AacCard) {
    const label = pickLocalized(card, 'text', lang);
    setStrip((prev) => [
      ...prev,
      { key: `${card.id}-${prev.length}`, label, imageUrl: card.imageUrl, colorKey: card.categoryId },
    ]);
  }

  function handleSpeak() {
    if (strip.length === 0) {
      return;
    }
    const text = strip.map((word) => word.label).join(' ');
    setStrip([]);
    void speak(text);
  }

  const canSpeak = strip.length > 0 && !isSpeaking;

  return (
    <View style={styles.container}>
      <View style={styles.stripCard}>
        <View style={styles.stripBox}>
          {strip.length === 0 ? (
            <Text style={styles.stripPlaceholder}>{t('aac.placeholder')}</Text>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.stripWords}
            >
              {strip.map((word) => {
                const tint = getKidColor(word.colorKey);
                return (
                  <View key={word.key} style={[styles.stripWord, { backgroundColor: tint.soft }]}>
                    <Image source={{ uri: word.imageUrl }} style={styles.stripWordImage} contentFit="contain" />
                    <Text style={styles.stripWordText} numberOfLines={1}>
                      {word.label}
                    </Text>
                  </View>
                );
              })}
            </ScrollView>
          )}
        </View>

        <Pressable
          onPress={handleSpeak}
          disabled={!canSpeak}
          accessibilityRole="button"
          accessibilityLabel={t('aac.speakLabel')}
          style={({ pressed }) => [
            styles.speakButton,
            !canSpeak && !isSpeaking && styles.speakButtonIdle,
            pressed && styles.speakButtonPressed,
          ]}
        >
          {isSpeaking ? (
            <ActivityIndicator color={colors.white} />
          ) : (
            <Icon name="volume" size={28} color={colors.white} />
          )}
        </Pressable>
      </View>

      <View style={styles.carouselZone} onLayout={handleCarouselLayout}>
        {isLoadingTiles || carouselHeight === null ? (
          <ActivityIndicator color={colors.primary} />
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.carousel}
          >
            {columns.map((column, columnIndex) => (
              // eslint-disable-next-line react/no-array-index-key
              <View key={columnIndex} style={styles.column}>
                {column.map((card) => (
                  <AacTile
                    key={card.id}
                    colorKey={card.categoryId}
                    label={pickLocalized(card, 'text', lang)}
                    imageUrl={card.imageUrl}
                    onPress={() => handleTapTile(card)}
                  />
                ))}
              </View>
            ))}
          </ScrollView>
        )}
      </View>

      <View style={styles.categoryZone}>
        {categoriesQuery.isPending ? (
          <ActivityIndicator color={colors.primary} />
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.categoryRow}
          >
            {(categoriesQuery.data ?? []).map((category) => (
              <AacCategoryChip
                key={category.id}
                id={category.id}
                label={pickLocalized(category, 'name', lang)}
                imageUrl={category.imageUrl}
                active={selectedCategoryId === category.id}
                onPress={() => handleSelectCategory(category.id)}
              />
            ))}
          </ScrollView>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  stripCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: spacing.screenX,
    paddingVertical: 10,
    paddingLeft: 12,
    paddingRight: 10,
    minHeight: 84,
    borderRadius: radii.lg,
    borderWidth: 2,
    borderColor: colors.primarySoft,
    backgroundColor: colors.surface,
  },
  stripBox: {
    flex: 1,
    justifyContent: 'center',
  },
  stripPlaceholder: {
    ...type.body,
    color: colors.inkFaint,
  },
  stripWords: {
    gap: 8,
    alignItems: 'center',
  },
  stripWord: {
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 8,
    paddingTop: 6,
    paddingBottom: 4,
    borderRadius: 14,
    minWidth: 56,
  },
  stripWordImage: {
    width: 34,
    height: 34,
  },
  stripWordText: {
    ...type.caption,
    color: colors.ink,
    maxWidth: 80,
  },
  speakButton: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0px 6px 14px rgba(31, 122, 140, 0.25)',
  },
  speakButtonIdle: {
    backgroundColor: colors.disabled,
    boxShadow: 'none',
  },
  speakButtonPressed: {
    backgroundColor: colors.primaryDark,
  },
  carouselZone: {
    // flex + minHeight:0 let this absorb whatever space is left over instead of
    // pushing the category row past the bottom of the screen.
    flex: 1,
    minHeight: 0,
    justifyContent: 'center',
    paddingVertical: CAROUSEL_PADDING_Y,
    marginTop: spacing.sm,
  },
  carousel: {
    gap: ROW_GAP - 2,
    paddingHorizontal: spacing.screenX,
    paddingVertical: 4,
  },
  column: {
    gap: ROW_GAP,
  },
  categoryZone: {
    paddingTop: spacing.xs,
    paddingBottom: spacing.md,
  },
  categoryRow: {
    paddingHorizontal: spacing.screenX,
    gap: spacing.xs,
  },
});
