import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import type { ComponentProps, ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { color } from '@/constants/theme';

export type MaterialIconName = ComponentProps<typeof MaterialIcons>['name'];

export function LightFrame({
  children,
  footer,
  headerTitle,
  progress,
  onBack,
}: {
  children: ReactNode;
  footer?: ReactNode;
  headerTitle?: string;
  progress?: number;
  /** Omit to hide the back button (a step with nothing to return to). */
  onBack?: () => void;
}) {
  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.safeArea}>
      <View style={styles.screen}>
        <TopHeader onBack={onBack} progress={progress} title={headerTitle} />
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          {children}
        </ScrollView>
        {footer}
      </View>
    </SafeAreaView>
  );
}

export function TopHeader({
  dark,
  progress,
  title,
  onBack,
}: {
  dark?: boolean;
  progress?: number;
  title?: string;
  onBack?: () => void;
}) {
  return (
    <View style={[styles.header, dark && styles.darkHeader]}>
      {onBack ? (
        <Pressable
          accessibilityLabel="Go back"
          accessibilityRole="button"
          hitSlop={10}
          onPress={onBack}
          style={styles.backButton}>
          <MaterialIcons color={dark ? color.white : color.text} name="chevron-left" size={28} />
        </Pressable>
      ) : (
        <View style={styles.backButton} />
      )}
      {title ? <Text style={[styles.headerTitle, dark && styles.darkText]}>{title}</Text> : null}
      {progress ? <StepDots current={progress} /> : null}
    </View>
  );
}

function StepDots({ current }: { current: number }) {
  return (
    <View style={styles.dots}>
      <View style={styles.dotsTrack}>
        {Array.from({ length: 4 }).map((_, index) => (
          <View
            key={index}
            style={[styles.dot, index < current ? styles.dotActive : styles.dotInactive]}
          />
        ))}
      </View>
    </View>
  );
}

export function CenteredTitle({ subtitle, title }: { subtitle: string; title: string }) {
  return (
    <View style={styles.centeredTitleBlock}>
      <Text style={styles.centeredTitle}>{title}</Text>
      <Text style={styles.centeredSubtitle}>{subtitle}</Text>
    </View>
  );
}

export function InfoNote({ icon = 'info-outline', text }: { icon?: MaterialIconName; text: string }) {
  return (
    <View style={styles.infoNote}>
      <MaterialIcons color={color.verificationBlue} name={icon} size={24} />
      <Text style={styles.infoNoteText}>{text}</Text>
    </View>
  );
}

export function FooterStack({
  children,
  helper,
}: {
  children: ReactNode;
  helper?: string;
}) {
  return (
    <View style={styles.footer}>
      {children}
      {helper ? <Text style={styles.footerHelper}>{helper}</Text> : null}
    </View>
  );
}

export function PrimaryButton({
  disabled,
  label,
  loading,
  onPress,
}: {
  disabled?: boolean;
  label: string;
  loading?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ busy: loading, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.primaryButton,
        disabled && styles.disabledButton,
        pressed && !disabled && verificationSharedStyles.pressed,
      ]}>
      {loading ? (
        <ActivityIndicator color={color.white} size="small" />
      ) : (
        <Text style={styles.primaryButtonText}>{label}</Text>
      )}
    </Pressable>
  );
}

export function SecondaryButton({
  dark,
  label,
  onPress,
}: {
  dark?: boolean;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.secondaryButton,
        dark && styles.secondaryButtonDark,
        pressed && verificationSharedStyles.pressed,
      ]}>
      <Text style={styles.secondaryButtonText}>{label}</Text>
    </Pressable>
  );
}

export function ReviewSection({
  children,
  title,
}: {
  children: ReactNode;
  title: string;
}) {
  return (
    <View style={styles.reviewSection}>
      <Text style={styles.reviewSectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

export function ReviewLine({
  label,
  link,
  value,
}: {
  label: string;
  link?: boolean;
  value: string;
}) {
  return (
    <Text style={verificationSharedStyles.reviewText}>
      {label}{'\n'}
      <Text style={link ? verificationSharedStyles.reviewLink : styles.reviewValue}>{value}</Text>
    </Text>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    backgroundColor: color.background,
    flex: 1,
  },
  screen: {
    backgroundColor: color.background,
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  header: {
    alignItems: 'center',
    backgroundColor: color.background,
    flexDirection: 'row',
    height: 55,
    paddingHorizontal: 18,
    position: 'relative',
  },
  darkHeader: {
    backgroundColor: '#090909',
  },
  backButton: {
    alignItems: 'center',
    height: 32,
    justifyContent: 'center',
    marginRight: 8,
    width: 32,
    zIndex: 2,
  },
  headerTitle: {
    color: color.text,
    fontFamily: 'Satoshi-Bold',
    fontSize: 18,
    lineHeight: 24,
  },
  darkText: {
    color: color.white,
  },
  dots: {
    alignItems: 'center',
    bottom: 0,
    left: 0,
    justifyContent: 'center',
    position: 'absolute',
    right: 0,
    top: 0,
    pointerEvents: 'none',
  },
  dotsTrack: {
    flexDirection: 'row',
    gap: 8,
    alignSelf: 'center',
    width: 144,
  },
  dot: {
    borderRadius: 3,
    flex: 1,
    height: 6,
  },
  dotActive: {
    backgroundColor: color.brandYellow,
  },
  dotInactive: {
    backgroundColor: 'rgba(241, 240, 228, 0.7)',
  },
  centeredTitleBlock: {
    alignItems: 'center',
    backgroundColor: color.background,
    gap: 8,
    paddingBottom: 16,
    paddingHorizontal: 18,
    paddingTop: 26,
  },
  centeredTitle: {
    color: color.text,
    fontFamily: 'Satoshi-Black',
    fontSize: 20,
    lineHeight: 26,
    textAlign: 'center',
  },
  centeredSubtitle: {
    color: color.text,
    fontFamily: 'Satoshi-Regular',
    fontSize: 13,
    lineHeight: 18,
    maxWidth: 292,
    textAlign: 'center',
  },
  infoNote: {
    alignItems: 'center',
    backgroundColor: color.verificationCard,
    borderRadius: 13,
    flexDirection: 'row',
    gap: 10,
    minHeight: 68,
    padding: 16,
  },
  infoNoteText: {
    color: color.textMuted,
    flex: 1,
    fontFamily: 'Satoshi-Regular',
    fontSize: 12,
    lineHeight: 18,
  },
  reviewSection: {
    gap: 14,
  },
  reviewSectionTitle: {
    color: color.text,
    fontFamily: 'Satoshi-Bold',
    fontSize: 15,
    lineHeight: 20,
  },
  reviewValue: {
    color: color.textMuted,
  },
  footer: {
    alignItems: 'center',
    backgroundColor: color.background,
    gap: 10,
    paddingBottom: 12,
    paddingHorizontal: 17,
    paddingTop: 12,
  },
  footerHelper: {
    color: color.textMuted,
    fontFamily: 'Satoshi-Regular',
    fontSize: 11,
    lineHeight: 15,
    textAlign: 'center',
  },
  primaryButton: {
    alignItems: 'center',
    backgroundColor: color.verificationBlue,
    borderRadius: 14,
    height: 43,
    justifyContent: 'center',
    width: '100%',
  },
  primaryButtonText: {
    color: color.white,
    fontFamily: 'Satoshi-Black',
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
  },
  secondaryButton: {
    alignItems: 'center',
    backgroundColor: color.background,
    borderColor: '#FFF0F0',
    borderRadius: 14,
    borderWidth: 1,
    height: 43,
    justifyContent: 'center',
    width: '100%',
  },
  secondaryButtonDark: {
    backgroundColor: color.white,
    borderColor: color.white,
  },
  secondaryButtonText: {
    color: color.text,
    fontFamily: 'Satoshi-Black',
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
  },
  disabledButton: {
    backgroundColor: color.textSubtle,
  },
});

export const verificationSharedStyles = StyleSheet.create({
  cardTitle: {
    color: color.text,
    fontFamily: 'Satoshi-Medium',
    fontSize: 15,
    lineHeight: 20,
  },
  cardDescription: {
    color: 'rgba(60,60,67,0.6)',
    fontFamily: 'Satoshi-Regular',
    fontSize: 13,
    lineHeight: 18,
  },
  reviewText: {
    color: color.textMuted,
    fontFamily: 'Satoshi-Regular',
    fontSize: 13,
    lineHeight: 18,
  },
  reviewLink: {
    color: color.verificationBlue,
    fontFamily: 'Satoshi-Bold',
    textDecorationLine: 'underline',
  },
  pressed: {
    opacity: 0.78,
  },
});
