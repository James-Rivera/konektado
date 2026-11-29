import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Link, Stack, useRouter, type Href } from 'expo-router';
import Head from 'expo-router/head';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { pilotContactEmail, pilotPolicyEffectiveDate, type PilotPolicy } from '@/constants/pilot-policies';
import { color, radius, space, typography } from '@/constants/theme';

type PolicyScreenProps = {
  policy: PilotPolicy;
  relatedHref: Href;
  relatedLabel: string;
};

export function PolicyScreen({ policy, relatedHref, relatedLabel }: PolicyScreenProps) {
  const router = useRouter();

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.screen}>
      <Head>
        <title>{policy.title} | Konektado</title>
      </Head>
      <Stack.Screen options={{ title: policy.title }} />
      <View style={styles.toolbar}>
        <Pressable
          accessibilityLabel="Go back"
          accessibilityRole="button"
          onPress={() => router.canGoBack() ? router.back() : router.replace('/(auth)')}
          style={({ pressed }) => [styles.back, pressed && styles.pressed]}>
          <MaterialIcons color={color.text} name="arrow-back" size={22} />
          <Text style={styles.backLabel}>Back</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.document}>
          <View style={styles.section}>
            <Text accessibilityRole="header" aria-level={1} style={styles.title}>{policy.title}</Text>
            <Text style={styles.body}>Effective {pilotPolicyEffectiveDate}</Text>
            <Text style={styles.body}>{policy.introduction}</Text>
          </View>
          {policy.sections.map(({ heading, paragraphs }) => (
            <View key={heading} style={styles.section}>
              <Text accessibilityRole="header" aria-level={2} style={styles.heading}>{heading}</Text>
              {paragraphs.map((paragraph) => <Text key={paragraph} style={styles.body}>{paragraph}</Text>)}
            </View>
          ))}
          <View style={styles.contact}>
            <Text accessibilityRole="header" aria-level={2} style={styles.heading}>Contact</Text>
            <Link asChild href={`mailto:${pilotContactEmail}`} style={styles.linkTarget}>
              <Pressable accessibilityRole="link">
                <Text style={styles.link}>{pilotContactEmail}</Text>
              </Pressable>
            </Link>
            <Link asChild href={relatedHref} style={styles.linkTarget}>
              <Pressable accessibilityRole="link">
                <Text style={styles.link}>{relatedLabel}</Text>
              </Pressable>
            </Link>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: color.background,
    flex: 1,
  },
  toolbar: {
    borderBottomColor: color.border,
    borderBottomWidth: 1,
    paddingHorizontal: space.lg,
    paddingVertical: space['2xs'],
  },
  back: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderRadius: radius.sm,
    flexDirection: 'row',
    gap: space.sm,
    minHeight: 44,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
  },
  pressed: {
    backgroundColor: color.primarySoft,
  },
  backLabel: {
    ...typography.button,
    color: color.text,
  },
  scroll: {
    alignItems: 'center',
    paddingHorizontal: space.xl,
    paddingTop: space['2xl'],
    paddingBottom: space['3xl'],
  },
  document: {
    gap: space['2xl'],
    maxWidth: 660,
    width: '100%',
  },
  section: {
    gap: space.md,
  },
  title: {
    ...typography.screenTitle,
    color: color.text,
  },
  heading: {
    ...typography.sectionTitle,
    color: color.text,
  },
  body: {
    ...typography.body,
    color: color.textMuted,
    fontSize: 16,
    lineHeight: 24,
  },
  contact: {
    alignItems: 'flex-start',
    borderTopColor: color.border,
    borderTopWidth: 1,
    gap: space.md,
    paddingTop: space.xl,
  },
  linkTarget: {
    justifyContent: 'center',
    minHeight: 44,
    paddingVertical: space.sm,
  },
  link: {
    ...typography.body,
    color: color.primaryText,
    fontSize: 16,
    lineHeight: 24,
    textDecorationLine: 'underline',
  },
});
