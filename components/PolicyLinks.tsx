import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { color, radius, space, typography } from '@/constants/theme';

const appPolicyLinks = [
  { href: '/terms', label: 'Terms of Service' },
  { href: '/privacy', label: 'Privacy Policy' },
] as const;

export function PolicyLinks({ privacyOnly = false }: { privacyOnly?: boolean }) {
  const links = privacyOnly ? appPolicyLinks.slice(1) : appPolicyLinks;

  return (
    <View style={styles.links}>
      {links.map(({ href, label }) => (
        <Link asChild href={href} key={href} style={styles.target}>
          <Pressable accessibilityRole="link">
            <Text style={styles.label}>{label}</Text>
          </Pressable>
        </Link>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  links: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
    justifyContent: 'center',
  },
  target: {
    alignItems: 'center',
    borderRadius: radius.sm,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
  },
  label: {
    ...typography.button,
    color: color.primaryText,
    textAlign: 'center',
    textDecorationLine: 'underline',
  },
});
