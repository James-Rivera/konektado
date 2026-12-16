import { useEffect, useState } from 'react';
import { Animated, Easing, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, View, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { color, radius, shadow, space } from '@/constants/theme';

interface BottomSheetProps {
  children: React.ReactNode;
  maxHeight?: string;
  onClose: () => void;
  visible: boolean;
  onShow?: () => void;
  avoidKeyboard?: boolean;
  keyboardAware?: boolean;
}

/**
 * BottomSheet component with smooth independent animations.
 *
 * The backdrop fades in (500ms) while the sheet simultaneously slides up from the bottom (700ms).
 * This creates a natural, polished animation where the two elements feel independent.
 *
 * @example
 * ```tsx
 * const [isOpen, setIsOpen] = useState(false);
 *
 * return (
 *   <>
 *     <Button onPress={() => setIsOpen(true)}>Open Sheet</Button>
 *
 *     <BottomSheet visible={isOpen} onClose={() => setIsOpen(false)}>
 *       <Text>Your content here</Text>
 *     </BottomSheet>
 *   </>
 * );
 * ```
 */
export function BottomSheet({ children, maxHeight = '82%', onClose, visible, onShow, avoidKeyboard = false, keyboardAware = false }: BottomSheetProps) {
  const insets = useSafeAreaInsets();
  const [backdropOpacity] = useState(() => new Animated.Value(0));
  const [sheetTranslateY] = useState(() => new Animated.Value(500));

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.timing(backdropOpacity, {
          toValue: 1,
          duration: 500,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(sheetTranslateY, {
          toValue: 0,
          duration: 700,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(backdropOpacity, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.timing(sheetTranslateY, {
          toValue: 500,
          duration: 300,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [visible, backdropOpacity, sheetTranslateY]);

  return (
    <Modal onShow={onShow} animationType="none" onRequestClose={onClose} statusBarTranslucent={!keyboardAware || Platform.OS !== 'android'} transparent visible={visible}>
      <KeyboardAvoidingView enabled={avoidKeyboard || (keyboardAware && Platform.OS === 'ios')} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.keyboardArea}>
      <Animated.View style={[styles.overlay, { opacity: backdropOpacity }]}>
        <Pressable accessibilityLabel="Close sheet" accessibilityRole="button" onPress={onClose} style={styles.backdrop} />
        <Animated.View
          accessibilityViewIsModal
          style={[
            styles.sheet,
            {
              maxHeight: maxHeight as any,
              paddingBottom: Math.max(insets.bottom + space.sm, space.lg),
              transform: [{ translateY: sheetTranslateY }],
            } as ViewStyle,
          ]}>
          <View style={styles.handle} />
          {children}
        </Animated.View>
      </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  keyboardArea: { flex: 1 },
  overlay: {
    backgroundColor: 'rgba(17,17,17,0.34)',
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
  },
  sheet: {
    backgroundColor: color.background,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    gap: space.lg,
    alignSelf: 'stretch',
    overflow: 'hidden',
    paddingHorizontal: space.xl,
    paddingTop: space.md,
    width: '100%',
    ...shadow.modal,
  },
  handle: {
    alignSelf: 'center',
    backgroundColor: color.border,
    borderRadius: radius.pill,
    height: 4,
    width: 44,
  },
});
