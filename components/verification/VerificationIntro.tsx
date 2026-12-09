import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { ImageBackground, StyleSheet, Text, View } from 'react-native';

import { KonektadoWordmark } from '@/components/KonektadoWordmark';
import { PolicyLinks } from '@/components/PolicyLinks';
import { color, radius } from '@/constants/theme';

import { CenteredTitle, InfoNote, verificationSharedStyles, type MaterialIconName } from './VerificationLayout';

export function IntroScreen() {
  return (
    <>
      <View style={styles.introHeroBlock}>
        <KonektadoWordmark size="small" />
        <Text style={styles.eyebrow}>Barangay E-Verification</Text>
        <ImageBackground
          imageStyle={styles.heroImage}
          source={require('../../assets/images/verification-hero-figma.jpg')}
          style={styles.hero}>
          <Text style={styles.heroText}>Build trust in your community</Text>
        </ImageBackground>
      </View>
      <View style={styles.contentBlock}>
        <Text style={styles.sectionTitle}>Why get verified?</Text>
        <Text style={styles.sectionCaption}>Access more features and connect safely in your community.</Text>
        <View style={styles.cardStack}>
          <RequirementCard
            filled
            icon="business-center"
            title="Post Jobs"
            description="Find workers in your barangay quickly"
          />
          <RequirementCard
            filled
            icon="chat"
            title="Message verified users"
            description="Connect directly with verified users"
          />
          <RequirementCard
            filled
            icon="description"
            title="Show interest in jobs"
            description="Get hired for nearby opportunities"
          />
          <RequirementCard
            filled
            icon="check-circle"
            title="Build trust in your community"
            description="Connect with real people in your barangay"
          />
        </View>
      </View>
    </>
  );
}

export function PreflightScreen() {
  return (
    <>
      <CenteredTitle
        subtitle="We verify your identity to keep Konektado safe and trustworthy for everyone."
        title="Verify your identity"
      />
      <View style={styles.contentBlock}>
        <Text style={styles.centerSectionTitle}>{"What you'll need"}</Text>
        <View style={styles.cardStack}>
          <RequirementCard
            icon="workspace-premium"
            title="Barangay Certificate"
            description="Recommended. No certificate? You can use a National ID, Driver's License, or Passport instead."
          />
          <RequirementCard
            icon="photo-camera"
            title="Selfie verification"
            description="Make sure your face is fully visible and uncovered."
          />
          <RequirementCard
            icon="lightbulb"
            title="Good lighting"
            description="Use a well-lit area so your document and face are clearly visible."
          />
        </View>
        {/* Data Privacy Act notice: shown before any ID photo is collected. */}
        <InfoNote
          icon="lock-outline"
          text="Your documents are private. Authorized barangay reviewers use them to verify you. They never appear on your public profile."
        />
        <PolicyLinks privacyOnly />
      </View>
    </>
  );
}

function RequirementCard({
  description,
  filled,
  icon,
  title,
}: {
  description: string;
  filled?: boolean;
  icon: MaterialIconName;
  title: string;
}) {
  return (
    <View style={[styles.requirementCard, filled && styles.requirementCardFilled]}>
      <MaterialIcons color={color.accentYellow} name={icon} size={filled ? 24 : 34} />
      <View style={styles.cardCopy}>
        <Text style={verificationSharedStyles.cardTitle}>{title}</Text>
        <Text style={verificationSharedStyles.cardDescription}>{description}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  introHeroBlock: {
    backgroundColor: color.background,
    paddingHorizontal: 21,
    paddingTop: 8,
  },
  eyebrow: {
    color: color.verificationBlue,
    fontFamily: 'Satoshi-Bold',
    fontSize: 14,
    lineHeight: 18,
  },
  hero: {
    height: 135,
    justifyContent: 'flex-end',
    marginTop: 10,
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 4,
    width: '100%',
  },
  heroImage: {
    borderRadius: radius.sm,
  },
  heroText: {
    color: color.white,
    fontFamily: 'Satoshi-Bold',
    fontSize: 14,
    lineHeight: 18,
    paddingBottom: 12,
    paddingHorizontal: 10,
  },
  contentBlock: {
    backgroundColor: color.background,
    gap: 8,
    paddingHorizontal: 19,
    paddingTop: 17,
  },
  sectionTitle: {
    color: color.text,
    fontFamily: 'Satoshi-Bold',
    fontSize: 14,
    lineHeight: 18,
  },
  sectionCaption: {
    color: color.textMuted,
    fontFamily: 'Satoshi-Regular',
    fontSize: 10,
    lineHeight: 14,
  },
  centerSectionTitle: {
    color: color.text,
    fontFamily: 'Satoshi-Bold',
    fontSize: 14,
    lineHeight: 18,
    marginBottom: 16,
    textAlign: 'center',
  },
  cardStack: {
    gap: 10,
  },
  requirementCard: {
    alignItems: 'center',
    backgroundColor: color.background,
    borderColor: '#FFF0F0',
    borderRadius: 14,
    flexDirection: 'row',
    gap: 10,
    minHeight: 72,
    padding: 16,
  },
  requirementCardFilled: {
    backgroundColor: color.verificationCard,
    borderBottomColor: 'rgba(0, 0, 0, 0.25)',
    borderBottomWidth: 1,
    borderColor: color.verificationCard,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 0,
    elevation: 1,
  },
  cardCopy: {
    flex: 1,
    gap: 2,
    minWidth: 0,
  },
});
