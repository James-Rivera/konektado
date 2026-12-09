import {
  DarkTheme,
  DefaultTheme,
  ThemeProvider,
} from "expo-router/react-navigation";
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts } from "expo-font";
import { Stack, useRootNavigationState, useRouter, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as SystemUI from "expo-system-ui";
import { useEffect, useState } from "react";
import { Platform } from "react-native";
import "react-native-reanimated";

import { AccountLoadingScreen, RecoveryScreen } from "@/components/recovery-screen";
import { AppSplashScreen } from "@/components/app-splash-screen";
import { FeedbackProvider } from "@/components/FeedbackProvider";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { ProfileProvider, useProfile } from "@/hooks/use-profile";
import { useProfileStatus } from "@/hooks/use-profile-status";

export const unstable_settings = {
  anchor: "(tabs)",
};

export default function RootLayout() {
  const colorScheme = useColorScheme();
  // Only the faces the UI uses: every font here is bundled and loaded before
  // the splash screen hides. The italic Black/Bold/Light/Medium files stay in
  // assets/ but are not referenced, so they no longer ship (DEC-138).
  const [fontsLoaded] = useFonts({
    "Satoshi-Black": require("../assets/images/fonts/Satoshi-Black.otf"),
    "Satoshi-Bold": require("../assets/images/fonts/Satoshi-Bold.otf"),
    "Satoshi-Italic": require("../assets/images/fonts/Satoshi-Italic.otf"),
    "Satoshi-Light": require("../assets/images/fonts/Satoshi-Light.otf"),
    "Satoshi-Medium": require("../assets/images/fonts/Satoshi-Medium.otf"),
    "Satoshi-Regular": require("../assets/images/fonts/Satoshi-Regular.otf"),
  });

  useEffect(() => {
    if (Platform.OS === "android") {
      SystemUI.setBackgroundColorAsync("#000000").catch(() => {
        // Non-critical; Android system UI support varies by shell/device.
      });
    }
  }, []);

  if (!fontsLoaded) {
    return <AppSplashScreen />;
  }

  return (
    <ThemeProvider value={colorScheme === "dark" ? DarkTheme : DefaultTheme}>
      <SafeAreaProvider>
        <FeedbackProvider>
          <ProfileProvider>
            <RootNavigator />
            <StatusBar style="dark" />
          </ProfileProvider>
        </FeedbackProvider>
      </SafeAreaProvider>
    </ThemeProvider>
  );
}

function RootNavigator() {
  const router = useRouter();
  const rootNavigationState = useRootNavigationState();
  const segments = useSegments();
  const isPolicyRoute = segments[0] === "terms" || segments[0] === "privacy";
  const isAuthRoute = segments[0] === "(auth)";
  const {
    loading,
    unavailable,
    accountKey,
    authenticated,
    needsRole,
    needsProfile,
    needsSignupPassword,
    needsPasswordRecovery,
    isAdmin,
  } = useProfileStatus();
  const { accountVersion, refresh, user } = useProfile();
  const [hasResolvedInitialStatus, setHasResolvedInitialStatus] = useState(false);

  // Latches once the first status load finishes. Set while rendering, so the
  // initial gate lifts in the same commit instead of one effect later.
  if (!loading && !hasResolvedInitialStatus) {
    setHasResolvedInitialStatus(true);
  }

  useEffect(() => {
    if (!rootNavigationState?.key) return;
    if (isPolicyRoute || loading || (unavailable && !needsPasswordRecovery && !needsSignupPassword)) return;

    const routeSegments = [...segments] as string[];
    const activeGroup = routeSegments[0];
    const isInternalRoute = activeGroup === "internal";
    const targetGroup = !authenticated
      ? "(auth)"
      : needsPasswordRecovery
        ? "(auth)"
      : needsSignupPassword
        ? "(auth)"
      : needsRole
        ? "(auth)"
        : needsProfile
          ? "(onboarding)"
          : isAdmin
            ? "admin"
          : "(tabs)";

    const targetPath = !authenticated
      ? "/(auth)"
      : needsPasswordRecovery
        ? "/(auth)/forgot-password"
      : needsSignupPassword
        ? "/(auth)/create-password"
      : needsRole
        ? "/(auth)/role"
        : needsProfile
          ? "/(onboarding)"
          : isAdmin
            ? "/admin/verifications"
          : "/(tabs)";

    // Identity verification and the all-set screen follow the profile save, so
    // they stay reachable once the resident no longer needs onboarding.
    const isOnboardingComplete =
      activeGroup === "(onboarding)" &&
      (routeSegments[1] === "complete" || routeSegments[1] === "verify");
    const isCompletingAuthRegistration =
      authenticated &&
      activeGroup === "(auth)" &&
      (routeSegments[1] === "register" || routeSegments[1] === "create-password") &&
      (needsRole || needsProfile);
    const isRecoveringPassword =
      activeGroup === "(auth)" && routeSegments[1] === "forgot-password";
    // Mirrors isMissingSignupPasswordRoute: a verified recovery session is a
    // full session, so pen it to the reset screen until a new password lands.
    const isMissingPasswordRecoveryRoute =
      needsPasswordRecovery && !isRecoveringPassword;
    const isMissingSignupPasswordRoute =
      needsSignupPassword &&
      !(activeGroup === "(auth)" && routeSegments[1] === "create-password");
    const isMissingRoleRoute =
      targetPath === "/(auth)/role" &&
      activeGroup === "(auth)" &&
      routeSegments[1] !== "role";
    const isMainAppRootRoute =
      targetGroup === "(tabs)" &&
      [
        "client",
        "conversation",
        "create-job",
        "create-job-preview",
        "create-service",
        "create-service-preview",
        "job",
        "notifications",
        "post",
        "profile",
        "saved",
        "services",
        "verification",
        "worker",
      ].includes(String(activeGroup));
    const isAdminInspectionRoute =
      isAdmin &&
      ["client", "conversation", "job", "services", "worker"].includes(String(activeGroup));

    if (
      (!isInternalRoute && isMissingPasswordRecoveryRoute) ||
      (!isInternalRoute && isMissingSignupPasswordRoute) ||
      (
        !isInternalRoute &&
        (activeGroup !== targetGroup || isMissingRoleRoute) &&
        !isMainAppRootRoute &&
        !isAdminInspectionRoute &&
        !(targetGroup === "(tabs)" && isOnboardingComplete) &&
        !isCompletingAuthRegistration &&
        !isRecoveringPassword
      )
    ) {
      router.replace(targetPath);
    }
  }, [
    authenticated,
    unavailable,
    isAdmin,
    isPolicyRoute,
    loading,
    needsPasswordRecovery,
    needsProfile,
    needsRole,
    needsSignupPassword,
    rootNavigationState?.key,
    router,
    segments,
  ]);

  if (!isPolicyRoute && loading) {
    if (!hasResolvedInitialStatus) return <AppSplashScreen />;

    const currentAccountKey = user ? `${user.id}:${accountVersion}` : null;
    // Public auth screens keep their form while the new account is being read.
    // Other screens remain gated until their account identity is resolved.
    if (!isAuthRoute && (unavailable || accountKey !== currentAccountKey)) {
      return <AccountLoadingScreen label="Checking your account…" />;
    }
  }

  if (!isPolicyRoute && unavailable && !needsPasswordRecovery && !needsSignupPassword) {
    return <RecoveryScreen retry={refresh} />;
  }

  if (segments[0] === "admin" && !isAdmin) {
    return <AccountLoadingScreen label="Checking account access…" />;
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="admin/photos/[photoId]" options={{ headerShown: false }} />
      <Stack.Screen name="admin/photos" options={{ headerShown: false }} />
      <Stack.Screen name="admin/reports" options={{ headerShown: false }} />
      <Stack.Screen name="admin/settings" options={{ headerShown: false }} />
      <Stack.Screen name="admin/users/[userId]" options={{ headerShown: false }} />
      <Stack.Screen name="admin/users" options={{ headerShown: false }} />
      <Stack.Screen name="admin/verifications/[requestId]" options={{ headerShown: false }} />
      <Stack.Screen name="admin/verifications" options={{ headerShown: false }} />
      <Stack.Screen name="client/[clientId]" options={{ headerShown: false }} />
      <Stack.Screen name="conversation/[conversationId]" options={{ headerShown: false }} />
      <Stack.Screen name="conversation/[conversationId]/details" options={{ headerShown: false }} />
      <Stack.Screen name="create-job" options={{ headerShown: false }} />
      <Stack.Screen name="create-job-preview" options={{ headerShown: false }} />
      <Stack.Screen name="create-service" options={{ headerShown: false }} />
      <Stack.Screen name="create-service-preview" options={{ headerShown: false }} />
      <Stack.Screen name="job/[jobId]" options={{ headerShown: false }} />
      <Stack.Screen name="internal/demo-editor" options={{ headerShown: false }} />
      <Stack.Screen name="internal/login" options={{ headerShown: false }} />
      <Stack.Screen name="notifications" options={{ headerShown: false }} />
      <Stack.Screen name="post/active" options={{ headerShown: false }} />
      <Stack.Screen name="post/renew" options={{ headerShown: false }} />
      <Stack.Screen name="profile/complete" options={{ headerShown: false }} />
      <Stack.Screen name="profile/credentials" options={{ headerShown: false }} />
      <Stack.Screen name="profile/discovery-preferences" options={{ headerShown: false }} />
      <Stack.Screen name="profile/settings" options={{ headerShown: false }} />
      <Stack.Screen name="saved" options={{ headerShown: false }} />
      <Stack.Screen name="services/[serviceId]" options={{ headerShown: false }} />
      <Stack.Screen name="verification" options={{ headerShown: false }} />
      <Stack.Screen name="worker/[workerId]" options={{ headerShown: false }} />
      <Stack.Screen
        name="modal"
        options={{ presentation: "modal", title: "Modal" }}
      />
      <Stack.Screen name="(onboarding)" options={{ headerShown: false }} />
      <Stack.Screen name="(auth)" options={{ headerShown: false }} />
    </Stack>
  );
}
