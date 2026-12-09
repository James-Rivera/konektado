import { ActivityIndicator } from 'react-native';

import { color } from '@/constants/theme';
import type { LegalNameEditPolicy } from '@/types/legal-name.types';
import type { VerificationUpload } from '@/types/onboarding.types';
import type {
  ContactOtpDeliveryStatus,
  ContactOtpStatusType,
  CreateVerificationRequestInput,
  VerificationIdType,
  VerificationStatus,
  VerificationSummary,
} from '@/types/verification.types';

import { CodeScreen, DetailsScreen } from './VerificationContact';
import {
  CaptureScreen,
  getDocumentScanCopy,
  IdTypeScreen,
  type CapturedVerificationPhoto,
} from './VerificationDocuments';
import { IntroScreen, PreflightScreen } from './VerificationIntro';
import { FooterStack, InfoNote, LightFrame, PrimaryButton, SecondaryButton } from './VerificationLayout';
import { ReviewScreen, type SelectedVerificationFiles } from './VerificationReview';
import { getFailureCopy, ResultScreen, SubmittedScreen, VerificationHistory } from './VerificationStatus';

export type { SelectedVerificationFiles } from './VerificationReview';

export type VerificationFlowStep =
  | 'intro'
  | 'preflight'
  | 'details'
  | 'code'
  | 'idType'
  | 'idFront'
  | 'idBack'
  | 'certificate'
  | 'facePhoto'
  | 'review'
  | 'submitted'
  | 'success'
  | 'failure';

export type VerificationFlowMode = 'standalone' | 'onboarding';

type VerificationFlowProps = {
  /**
   * `onboarding` runs verification as the last part of joining: it opens on
   * the requirements screen, offers "Do this later", and ends on the all-set
   * screen. `standalone` is the existing /verification route.
   */
  mode?: VerificationFlowMode;
  contactCode: string;
  contactCanVerify: boolean;
  contactDeliveryStatus: ContactOtpDeliveryStatus | null;
  contactSending: boolean;
  contactStatusMessage: string | null;
  contactStatusType: ContactOtpStatusType;
  contactVerifying: boolean;
  files: SelectedVerificationFiles;
  form: CreateVerificationRequestInput;
  loadingPrefill: boolean;
  loadError?: string | null;
  history?: VerificationSummary[];
  legalNameEdit: LegalNameEditPolicy;
  latestRequestStatus?: VerificationStatus | null;
  rejectedReason?: string | null;
  step: VerificationFlowStep;
  submitting: boolean;
  onBack: () => void;
  onCapturePhoto: (fileType: VerificationUpload['fileType'], photo: CapturedVerificationPhoto) => void;
  onChangeContactCode: (value: string) => void;
  onChangeField: (field: keyof CreateVerificationRequestInput, value: string | null) => void;
  onChooseIdType: (idType: VerificationIdType) => void;
  onContinue: () => void;
  onContinueBrowsing: () => void;
  onDoLater?: () => void;
  onUseDifferentIdType: () => void;
  onPickFile: (fileType: VerificationUpload['fileType']) => void;
  onProceedHome: () => void;
  onRemoveFile: (fileType: VerificationUpload['fileType']) => void;
  onResendContactCode: () => void;
  onResubmit: () => void;
  onRetry?: () => void;
  onViewProfile: () => void;
  retryAfterSeconds: number;
};

export function FigmaVerificationFlow({
  mode = 'standalone',
  contactCode,
  contactCanVerify,
  contactDeliveryStatus,
  contactSending,
  contactStatusMessage,
  contactStatusType,
  contactVerifying,
  files,
  form,
  loadingPrefill,
  loadError,
  history = [],
  legalNameEdit,
  latestRequestStatus,
  rejectedReason,
  step,
  submitting,
  onBack,
  onCapturePhoto,
  onChangeContactCode,
  onChangeField,
  onChooseIdType,
  onContinue,
  onContinueBrowsing,
  onDoLater,
  onPickFile,
  onProceedHome,
  onRemoveFile,
  onResendContactCode,
  onResubmit,
  onRetry,
  onUseDifferentIdType,
  onViewProfile,
  retryAfterSeconds,
}: VerificationFlowProps) {
  const isOnboarding = mode === 'onboarding';

  if (loadingPrefill || loadError) {
    return (
      <LightFrame
        footer={loadError && onRetry ? <PrimaryButton label="Retry" onPress={onRetry} /> : undefined}
        headerTitle="Barangay verification"
        onBack={onBack}>
        {loadingPrefill ? (
          <ActivityIndicator accessibilityLabel="Loading verification status" color={color.verificationBlue} />
        ) : (
          <InfoNote text={loadError ?? ''} />
        )}
      </LightFrame>
    );
  }
  // Progress uses the four joining phases during onboarding (account, profile,
  // identity, review); the standalone route keeps its own step numbering.
  const phase = (standaloneStep: number) => (isOnboarding ? 3 : standaloneStep);

  if (step === 'intro') {
    return (
      <LightFrame
        footer={
          <FooterStack>
            <PrimaryButton label="Let's Start" onPress={onContinue} />
            <SecondaryButton label="Continue Browsing" onPress={onContinueBrowsing} />
          </FooterStack>
        }
        headerTitle="Get Verified"
        onBack={onBack}>
        <IntroScreen />
      </LightFrame>
    );
  }

  if (step === 'preflight') {
    // Figma 1493:2645 "Verify your identity". During onboarding there is no
    // earlier step to return to (the profile was just saved), so the header
    // back button is replaced by an explicit "Do this later".
    return (
      <LightFrame
        footer={
          <FooterStack helper="Takes about 2-3 minutes to submit">
            <PrimaryButton label="Start verification" onPress={onContinue} />
            {isOnboarding && onDoLater ? (
              <SecondaryButton label="Do this later" onPress={onDoLater} />
            ) : null}
          </FooterStack>
        }
        onBack={isOnboarding ? undefined : onBack}
        progress={3}>
        <PreflightScreen />
      </LightFrame>
    );
  }

  if (step === 'details') {
    const waitingToRetry = !contactCanVerify && retryAfterSeconds > 0;
    let continueLabel = 'Continue';
    if (contactSending) {
      continueLabel = 'Sending code...';
    } else if (waitingToRetry) {
      continueLabel = `Try again in ${retryAfterSeconds}s`;
    }

    return (
      <LightFrame
        footer={
          <FooterStack>
            <PrimaryButton
              disabled={loadingPrefill || contactSending || waitingToRetry}
              label={continueLabel}
              onPress={onContinue}
            />
          </FooterStack>
        }
        onBack={onBack}
        progress={phase(1)}>
        <DetailsScreen
          contactStatusMessage={!contactCanVerify ? contactStatusMessage : null}
          contactStatusType={contactStatusType}
          form={form}
          legalNameEdit={legalNameEdit}
          loading={loadingPrefill}
          onChangeField={onChangeField}
        />
      </LightFrame>
    );
  }

  if (step === 'code') {
    return (
      <LightFrame
        footer={
          <FooterStack>
            <PrimaryButton
              disabled={!contactCanVerify || contactCode.length !== 6 || contactVerifying}
              label={contactVerifying ? 'Checking code...' : 'Continue'}
              onPress={onContinue}
            />
          </FooterStack>
        }
        onBack={onBack}
        progress={phase(1)}>
        <CodeScreen
          canVerify={contactCanVerify}
          contactCode={contactCode}
          deliveryStatus={contactDeliveryStatus}
          phone={form.phone}
          statusMessage={contactStatusMessage}
          statusType={contactStatusType}
          onChangeContactCode={onChangeContactCode}
          onResend={onResendContactCode}
          retryAfterSeconds={retryAfterSeconds}
        />
      </LightFrame>
    );
  }

  if (step === 'idType') {
    return (
      <LightFrame
        footer={<FooterStack><PrimaryButton label="Continue" onPress={onContinue} /></FooterStack>}
        onBack={onBack}
        progress={phase(2)}>
        <IdTypeScreen
          selectedIdType={form.idType}
          onChooseIdType={onChooseIdType}
        />
      </LightFrame>
    );
  }

  if (step === 'idFront') {
    const copy = getDocumentScanCopy(form.idType, 'front');

    return (
      <CaptureScreen
        file={files.idFront}
        frame="landscape"
        progress={phase(2)}
        secondaryLink={{ label: 'Use a different ID type', onPress: onUseDifferentIdType }}
        reminder={copy.reminder}
        subtitle={copy.subtitle}
        title={copy.title}
        onBack={onBack}
        onCapture={(photo) => onCapturePhoto('id_front', photo)}
        onContinue={onContinue}
        onRemove={() => onRemoveFile('id_front')}
        onUpload={() => onPickFile('id_front')}
      />
    );
  }

  if (step === 'idBack') {
    const copy = getDocumentScanCopy(form.idType, 'back');

    return (
      <CaptureScreen
        file={files.idBack}
        frame="landscape"
        progress={phase(2)}
        reminder={copy.reminder}
        subtitle={copy.subtitle}
        title={copy.title}
        onBack={onBack}
        onCapture={(photo) => onCapturePhoto('id_back', photo)}
        onContinue={onContinue}
        onRemove={() => onRemoveFile('id_back')}
        onUpload={() => onPickFile('id_back')}
      />
    );
  }

  if (step === 'certificate') {
    const copy = getDocumentScanCopy(form.idType);

    return (
      <CaptureScreen
        file={files.certificate}
        frame="portrait"
        progress={phase(2)}
        secondaryLink={{ label: 'Use a different ID type', onPress: onUseDifferentIdType }}
        reminder={copy.reminder}
        subtitle={copy.subtitle}
        title={copy.title}
        onBack={onBack}
        onCapture={(photo) => onCapturePhoto('certification', photo)}
        onContinue={onContinue}
        onRemove={() => onRemoveFile('certification')}
        onUpload={() => onPickFile('certification')}
      />
    );
  }

  if (step === 'facePhoto') {
    return (
      <CaptureScreen
        file={files.facePhoto}
        frame="face"
        progress={3}
        reminder="Look directly at the camera. Remove masks, hats, or sunglasses."
        subtitle="Make sure your face is clear and well-lit"
        title="Take a selfie"
        onBack={onBack}
        onCapture={(photo) => onCapturePhoto('other', photo)}
        onContinue={onContinue}
        onRemove={() => onRemoveFile('other')}
        onUpload={() => onPickFile('other')}
      />
    );
  }

  if (step === 'review') {
    return (
      <LightFrame
        footer={
          <FooterStack>
            <PrimaryButton
              disabled={submitting}
              label="Continue"
              loading={submitting}
              onPress={onContinue}
            />
          </FooterStack>
        }
        onBack={onBack}
        progress={4}>
        <ReviewScreen
          files={files}
          form={form}
        />
      </LightFrame>
    );
  }

  if (step === 'success') {
    return (
      <ResultScreen
        icon="check-circle"
        iconColor="#2F9E44"
        history={history}
        note="You can now post jobs, show interest in jobs, message users, and receive reviews based on your role."
        primaryLabel="Proceed to Konektado"
        secondaryLabel="View profile"
        subtitle="You have been approved for Konektado"
        title="You are verified"
        onBack={onBack}
        onPrimary={onProceedHome}
        onSecondary={onViewProfile}
      />
    );
  }

  if (step === 'failure') {
    const failureCopy = getFailureCopy(latestRequestStatus, rejectedReason);

    return (
      <ResultScreen
        danger
        history={history}
        icon="sentiment-dissatisfied"
        iconColor={color.verificationBlue}
        note={failureCopy.note}
        noteTitle={failureCopy.noteTitle}
        primaryLabel={failureCopy.primaryLabel}
        secondaryLabel="Contact Support"
        subtitle={failureCopy.subtitle}
        title={failureCopy.title}
        onBack={onBack}
        onPrimary={onResubmit}
        onSecondary={onProceedHome}
      />
    );
  }

  return (
    <LightFrame
      footer={
        <FooterStack>
          <PrimaryButton label={isOnboarding ? 'Continue' : 'Back to Konektado'} onPress={onProceedHome} />
        </FooterStack>
      }
      onBack={isOnboarding ? undefined : onBack}
      progress={isOnboarding ? 4 : undefined}>
      <SubmittedScreen />
      <VerificationHistory history={history} />
    </LightFrame>
  );
}
