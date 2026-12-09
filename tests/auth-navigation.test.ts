import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { componentElements, runtimeComponent } from './helpers/runtime-component';

const resident = {
  loading: false,
  authenticated: true,
  needsRole: true,
  needsProfile: true,
};

function authNavigation(segments: string[], changes: Partial<typeof resident> & {
  needsPasswordRecovery?: boolean;
  needsSignupPassword?: boolean;
} = {}) {
  const replacements: string[] = [];
  const stack = Object.assign(() => null, { Screen: 'Screen' });
  const fonts = Object.fromEntries(['Black', 'Bold', 'Italic', 'Light', 'Medium', 'Regular'].map(
    (weight) => [`../assets/images/fonts/Satoshi-${weight}.otf`, 1],
  ));
  const app = runtimeComponent('@/app/_layout', 'default', {
    ...fonts,
    react: {
      useEffect: (effect: () => void) => effect(),
      useState: (value: unknown) => [value, () => undefined],
    },
    'expo-router': {
      Stack: stack,
      useRootNavigationState: () => ({ key: 'root' }),
      useRouter: () => ({ replace: (path: string) => replacements.push(path) }),
      useSegments: () => segments,
    },
    'expo-router/react-navigation': { DefaultTheme: {}, ThemeProvider: 'ThemeProvider' },
    'expo-font': { useFonts: () => [true] },
    'expo-status-bar': { StatusBar: 'StatusBar' },
    'expo-system-ui': {},
    'react-native': { Platform: { OS: 'web' } },
    'react-native-reanimated': {},
    'react-native-safe-area-context': { SafeAreaProvider: 'SafeAreaProvider' },
    '@/components/recovery-screen': {},
    '@/components/app-splash-screen': {},
    '@/components/FeedbackProvider': { FeedbackProvider: 'FeedbackProvider' },
    '@/hooks/use-color-scheme': { useColorScheme: () => 'light' },
    '@/hooks/use-profile': { ProfileProvider: 'ProfileProvider', useProfile: () => ({}) },
    '@/hooks/use-profile-status': { useProfileStatus: () => ({ ...resident, ...changes }) },
  });
  const navigator = componentElements(app.render()).find(
    (element) => typeof element.type === 'function' && element.type.name === 'RootNavigator',
  );
  assert.ok(navigator, 'the root layout should mount its navigator');
  navigator.type();
  return replacements;
}

describe('auth navigation after password sign-in', () => {
  it('opens role selection for a signed-in resident with no selected role', () => {
    assert.deepEqual(authNavigation(['(auth)', 'login']), ['/(auth)/role']);
    assert.deepEqual(authNavigation(['(auth)']), ['/(auth)/role']);
  });

  it('leaves a signed-out resident and an unresolved sign-in on the login form', () => {
    assert.deepEqual(authNavigation(['(auth)', 'login'], { authenticated: false }), []);
    assert.deepEqual(authNavigation(['(auth)', 'login'], { loading: true }), []);
  });

  it('keeps role selection and the active registration and recovery flows in place', () => {
    for (const screen of ['role', 'register', 'create-password', 'forgot-password']) {
      assert.deepEqual(authNavigation(['(auth)', screen]), [], screen);
    }
  });

  it('prioritizes required password steps before role selection', () => {
    assert.deepEqual(
      authNavigation(['(auth)', 'login'], { needsPasswordRecovery: true }),
      ['/(auth)/forgot-password'],
    );
    assert.deepEqual(
      authNavigation(['(auth)', 'login'], { needsSignupPassword: true }),
      ['/(auth)/create-password'],
    );
  });

  it('resumes profile setup when the resident already selected a role', () => {
    assert.deepEqual(
      authNavigation(['(auth)', 'login'], { needsRole: false }),
      ['/(onboarding)'],
    );
  });
});
