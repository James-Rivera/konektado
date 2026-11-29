import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
    CheckRow,
    OnboardingButton,
    OnboardingFormScaffold,
    ReviewField,
    onboardingColors,
} from '@/components/onboarding/FigmaOnboarding';
import { PolicyLinks } from '@/components/PolicyLinks';
import { getDisplayLabelForOfferedDeliveryMode } from '@/constants/service-taxonomy';

import { useOnboarding } from './onboarding-context';
import { showAlert } from '@/utils/alert';

export default function ReviewStep() {
  const router = useRouter();
  const { draft, role, saveProfile, saving } = useOnboarding();
  // Consent must be an explicit action, never pre-ticked (Data Privacy Act).
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [confirmedInfo, setConfirmedInfo] = useState(false);
  const [confirmationError, setConfirmationError] = useState<string | null>(null);
  const offeredServices = [...draft.offeredServices, ...draft.customOfferedServices].join(', ');
  const neededServices = [...draft.neededServices, ...draft.customNeededServices].join(', ');
  const offeredDeliveryMode = getDisplayLabelForOfferedDeliveryMode(draft.offeredDeliveryMode);

  useEffect(() => {
    if (role === 'provider' || role === 'client') return;

    router.replace({
      pathname: '/(auth)/role',
      params: { returnTo: '/(onboarding)/job' },
    });
  }, [role, router]);

  const submit = async () => {
    if (role !== 'provider' && role !== 'client') {
      showAlert(
        'Choose how you will use Konektado',
        'Select whether you want to find work or hire someone before reviewing your details.',
      );
      router.replace({
        pathname: '/(auth)/role',
        params: { returnTo: '/(onboarding)/job' },
      });
      return;
    }

    if (!acceptedTerms || !confirmedInfo) {
      setConfirmationError('Please agree to the terms and confirm your information is correct.');
      return;
    }

    setConfirmationError(null);
    const saved = await saveProfile();
    if (saved) {
      // Identity verification is the last phase of joining (DEC-124). The
      // profile is saved first, so "Do this later" still leaves a complete
      // browse-only account and the legal-name lock never blocks this save.
      router.replace('/(onboarding)/verify' as never);
    }
  };

  const fullName = `${draft.firstName} ${draft.lastName}`.trim() || 'Not provided';
  const address = [
    draft.streetAddress.trim(),
    draft.barangay ? `Brgy. ${draft.barangay}` : '',
    [draft.city, 'Batangas'].filter(Boolean).join(', '),
  ]
    .filter(Boolean)
    .join('\n');

  return (
    <>
      <StatusBar style="dark" />
      <OnboardingFormScaffold
        currentStep={2}
        footer={<OnboardingButton label={saving ? 'Saving...' : 'Continue'} loading={saving} onPress={submit} />}
        helper="Check your details. Next, you will verify your identity with your barangay."
        onBack={() => router.back()}
        title="Review your profile">
        <View style={styles.reviewCard}>
          <ReviewField label="Full Name" value={fullName} />
          <ReviewField label="Address" multiline value={address || 'Not provided'} />
          <ReviewField label="Birthdate" value={draft.birthdate || 'Not provided'} />
          {role === 'provider' ? (
            <>
              <ReviewField label="Work setup" value={offeredDeliveryMode || 'Not provided'} />
              <ReviewField label="Offered services" value={offeredServices || 'Not provided'} />
            </>
          ) : null}
          {role === 'client' ? (
            <ReviewField label="Needed services" value={neededServices || 'Not provided'} />
          ) : null}
        </View>

        <View style={styles.checks}>
          <PolicyLinks />
          <CheckRow
            checked={acceptedTerms}
            onPress={() => {
              setAcceptedTerms((value) => !value);
              if (confirmationError) setConfirmationError(null);
            }}>
            I agree to the Terms of Service and acknowledge the Privacy Policy
          </CheckRow>
          <CheckRow
            checked={confirmedInfo}
            onPress={() => {
              setConfirmedInfo((value) => !value);
              if (confirmationError) setConfirmationError(null);
            }}>
            I confirm that the information I provided is correct
          </CheckRow>
          {confirmationError ? <Text style={styles.errorText}>{confirmationError}</Text> : null}
        </View>
      </OnboardingFormScaffold>
    </>
  );
}

const styles = StyleSheet.create({
  reviewCard: {
    borderColor: onboardingColors.borderSoft,
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
  },
  checks: {
    gap: 7,
    marginTop: 2,
  },
  errorText: {
    color: '#B91C1C',
    fontFamily: 'Satoshi-Medium',
    fontSize: 12,
    lineHeight: 17,
  },
});
