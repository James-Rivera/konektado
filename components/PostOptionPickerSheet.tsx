import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { searchSkillOptions } from '@/services/service-classification';
import { getStoredMvpServiceOption } from '@/constants/service-taxonomy';
import { color, radius, space, typography } from '@/constants/theme';

type PostOptionPickerSheetProps = {
  allOptions: string[];
  description: string;
  keyboardAware?: boolean;
  popularLabel?: string;
  popularOptions?: string[];
  searchPlaceholder: string;
  selectedValue?: string | null;
  title: string;
  visible: boolean;
  onClose: () => void;
  onSelect: (value: string) => void;
};

export function PostOptionPickerSheet({
  allOptions,
  description,
  keyboardAware,
  popularLabel = 'Popular',
  popularOptions = [],
  searchPlaceholder,
  selectedValue,
  title,
  visible,
  onClose,
  onSelect,
}: PostOptionPickerSheetProps) {
  const [query, setQuery] = useState('');
  // Clear the search when the sheet closes. Done during render rather than in
  // an effect so a stale query never survives into a reopen's first frame.
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (!visible) setQuery('');
  }

  const filteredOptions = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    if (!normalizedQuery) return allOptions;
    const matches = new Set(searchSkillOptions(query, 100).map(result => result.service));
    return allOptions.filter(option => option.toLowerCase().includes(normalizedQuery) || matches.has(getStoredMvpServiceOption(option)!));
  }, [allOptions, query]);

  const shownPopularOptions = useMemo(
    () => popularOptions.filter((option) => allOptions.includes(option)),
    [allOptions, popularOptions],
  );

  const selectOption = (option: string) => {
    onSelect(option);
    onClose();
  };

  return (
    <BottomSheet keyboardAware={keyboardAware} maxHeight={keyboardAware ? '94%' : '72%'} onClose={onClose} visible={visible}>
      <View style={styles.header}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.description}>{description}</Text>
      </View>

      <View style={styles.searchBox}>
        <TextInput
          accessibilityLabel={searchPlaceholder}
          onChangeText={setQuery}
          placeholder={searchPlaceholder}
          placeholderTextColor={color.textSubtle}
          style={styles.searchInput}
          value={query}
        />
        <MaterialIcons color={color.primary} name="search" size={24} />
      </View>

      {!query.trim() && shownPopularOptions.length ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{popularLabel}</Text>
          <View style={styles.pillRow}>
            {shownPopularOptions.map((option) => {
              const active = option === selectedValue;
              return (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  key={option}
                  onPress={() => selectOption(option)}
                  style={({ pressed }) => [styles.pill, active && styles.pillActive, pressed && styles.pressed]}>
                  <Text style={[styles.pillText, active && styles.pillTextActive]}>{option}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      {!query.trim() || !keyboardAware ? (
        <>
          <View style={styles.listHeader}>
            <Text style={styles.sectionTitle}>All options</Text>
          </View>
          <Text style={styles.listHint}>Scroll to see more options.</Text>
        </>
      ) : null}

      <View style={[styles.listShell, keyboardAware && styles.shrinkableList]}>
        <ScrollView
          style={keyboardAware ? styles.shrinkableList : styles.listScroll}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator>
          {filteredOptions.map((option, index) => {
            const active = option === selectedValue;
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                key={option}
                onPress={() => selectOption(option)}
                style={({ pressed }) => [
                  styles.optionRow,
                  index === 0 && styles.optionRowTop,
                  pressed && styles.pressed,
                ]}>
                <Text style={[styles.optionText, active && styles.optionTextActive]}>{option}</Text>
              </Pressable>
            );
          })}
          {!filteredOptions.length ? <Text style={styles.emptyText}>No matches found.</Text> : null}
        </ScrollView>
        {keyboardAware ? null : <View pointerEvents="none" style={styles.listFade} />}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: space.xs,
  },
  title: {
    ...typography.sectionTitle,
    color: '#050505',
  },
  description: {
    ...typography.body,
    color: '#050505',
  },
  searchBox: {
    alignItems: 'center',
    borderColor: color.border,
    borderRadius: 22,
    borderWidth: 1,
    flexDirection: 'row',
    gap: space.sm,
    minHeight: 42,
    paddingHorizontal: space.md,
  },
  searchInput: {
    ...typography.caption,
    color: color.text,
    flex: 1,
    minHeight: 40,
  },
  section: {
    gap: space.lg,
  },
  sectionTitle: {
    ...typography.sectionTitle,
    color: '#050505',
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  pill: {
    alignItems: 'center',
    borderColor: color.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 32,
    minWidth: 75,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  pillActive: {
    backgroundColor: color.cardTint,
    borderColor: color.primary,
  },
  pillText: {
    ...typography.captionMedium,
    color: color.textMuted,
    textAlign: 'center',
  },
  pillTextActive: {
    color: color.primary,
    fontFamily: 'Satoshi-Bold',
  },
  listHeader: {
    minHeight: 22,
  },
  listHint: {
    ...typography.caption,
    color: color.textMuted,
    marginTop: -10,
  },
  listShell: {
    position: 'relative',
  },
  listScroll: {
    maxHeight: 170,
  },
  shrinkableList: {
    flexShrink: 1,
    minHeight: 0,
  },
  listContent: {
    paddingBottom: space.xl + 18,
  },
  listFade: {
    backgroundColor: 'rgba(255,255,255,0.92)',
    bottom: 0,
    height: 28,
    left: 0,
    position: 'absolute',
    right: 0,
  },
  optionRow: {
    borderBottomColor: '#F6F6FB',
    borderBottomWidth: 1,
    minHeight: 44,
    justifyContent: 'center',
    paddingVertical: space.md,
  },
  optionRowTop: {
    borderTopColor: '#F6F6FB',
    borderTopWidth: 1,
  },
  optionText: {
    fontFamily: 'Satoshi-Medium',
    fontSize: 16,
    lineHeight: 22,
    color: '#AFAFAF',
  },
  optionTextActive: {
    color: color.verificationBlue,
  },
  emptyText: {
    ...typography.body,
    color: color.textMuted,
    paddingVertical: space.lg,
  },
  pressed: {
    opacity: 0.72,
  },
});
