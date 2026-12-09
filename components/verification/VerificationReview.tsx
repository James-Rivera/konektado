import { StyleSheet, Text, View } from 'react-native';

import { color } from '@/constants/theme';
import type { VerificationUpload } from '@/types/onboarding.types';
import type { CreateVerificationRequestInput } from '@/types/verification.types';
import { NAME_SUBMISSION_WARNING } from '@/utils/verified-name-policy';

import { idTypeLabels } from './VerificationDocuments';
import { CenteredTitle, InfoNote, ReviewLine, ReviewSection, verificationSharedStyles } from './VerificationLayout';

export type SelectedVerificationFiles = {
  certificate?: VerificationUpload;
  facePhoto?: VerificationUpload;
  idBack?: VerificationUpload;
  idFront?: VerificationUpload;
};

export function ReviewScreen({
  files,
  form,
}: {
  files: SelectedVerificationFiles;
  form: CreateVerificationRequestInput;
}) {
  const fullName = `${form.firstName} ${form.lastName}`.trim() || 'Not provided';
  const usesCertificate = form.idType === 'barangay_certificate';

  return (
    <>
      <CenteredTitle
        subtitle="Check your details before sending them for verification"
        title="Review and submit"
      />
      <View style={styles.reviewBlock}>
        <View style={styles.reviewCard}>
          <ReviewSection title="Personal Details">
            <ReviewLine label="Full Name:" value={fullName} />
            <ReviewLine label="Email:" value={form.email || 'Not provided'} />
          </ReviewSection>
          <ReviewSection title="Documents">
            <ReviewLine label="Document to submit:" value={idTypeLabels[form.idType]} />
            {usesCertificate ? (
              <ReviewLine link label="Certificate:" value={files.certificate ? 'Uploaded' : 'Missing'} />
            ) : (
              <>
                <ReviewLine link label="ID Front:" value={files.idFront ? 'Uploaded' : 'Missing'} />
                <ReviewLine link label="ID Back:" value={files.idBack ? 'Uploaded' : 'Missing'} />
              </>
            )}
            <ReviewLine link label="Face Photo:" value={files.facePhoto ? 'Uploaded' : 'Missing'} />
          </ReviewSection>
          <ReviewSection title="Barangay">
            <Text style={verificationSharedStyles.reviewText}>
              Verification handled by{'\n'}
              <Text style={styles.reviewBold}>{form.barangay || 'Barangay San Pedro'}.</Text>
            </Text>
            <Text style={verificationSharedStyles.reviewText}>
              Not your barangay? <Text style={verificationSharedStyles.reviewLink}>Edit</Text>
            </Text>
          </ReviewSection>
        </View>
        <InfoNote text={NAME_SUBMISSION_WARNING} />
        <InfoNote text="Your documents are only visible to authorized barangay admins for verification" />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  reviewBlock: {
    gap: 16,
    paddingHorizontal: 17,
    paddingTop: 10,
  },
  reviewCard: {
    borderColor: '#E8E8ED',
    borderRadius: 14,
    borderWidth: 1,
    gap: 12,
    paddingHorizontal: 21,
    paddingVertical: 26,
  },
  reviewBold: {
    color: color.textMuted,
    fontFamily: 'Satoshi-Bold',
  },
});
