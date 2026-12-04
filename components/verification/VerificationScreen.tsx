import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  FigmaVerificationFlow,
  type SelectedVerificationFiles,
  type VerificationFlowMode,
  type VerificationFlowStep,
} from '@/components/verification/FigmaVerificationFlow';
import {
  cancelIncompleteVerificationRequest,
  createVerificationRequest,
  sendContactVerificationCode,
  verifyContactVerificationCode,
} from '@/services/verification.service';
import { useProfile } from '@/hooks/use-profile';
import type { VerificationUpload } from '@/types/onboarding.types';
import type {
  ContactOtpDeliveryStatus,
  ContactOtpStatusType,
  CreateVerificationRequestInput,
  VerificationIdType,
} from '@/types/verification.types';
import { getLegalNameEditPolicy } from '@/utils/verified-name-policy';
import { showAlert } from '@/utils/alert';
import { getSavedVerificationStep, resolveResidentVerification } from '@/utils/resident-verification';

type VerificationFormState = CreateVerificationRequestInput;

const emptyForm: VerificationFormState = {
  barangay: 'San Pedro',
  birthdate: '',
  city: 'Santo Tomas',
  contactOtpChallengeId: null,
  email: null,
  files: [],
  firstName: '',
  idType: 'barangay_certificate',
  lastName: '',
  note: '',
  phone: '',
  servicesOrPurpose: '',
  streetAddress: '',
};

/**
 * Verification controller shared by `/verification` (standalone) and the last
 * phase of onboarding (`/(onboarding)/verify`). The screen state machine is the
 * same; onboarding opens on the requirements screen, can be deferred with
 * "Do this later", and finishes on the all-set screen instead of Home.
 */
export function VerificationScreen({ mode = 'standalone' }: { mode?: VerificationFlowMode }) {
  const profileState = useProfile();
  return <VerificationController key={profileState.user?.id} mode={mode} profileState={profileState} />;
}

function VerificationController({
  mode,
  profileState,
}: {
  mode: VerificationFlowMode;
  profileState: ReturnType<typeof useProfile>;
}) {
  const router = useRouter();
  const isOnboarding = mode === 'onboarding';
  const { error: profileError, loading, preferences, profile, refresh, user, verification, verificationError } = profileState;
  const [formStep, setStep] = useState<VerificationFlowStep>(isOnboarding ? 'preflight' : 'intro');
  const [formDraft, setFormDraft] = useState<VerificationFormState | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [editingRequestId, setEditingRequestId] = useState<string | null>(null);
  const [submittedRequestId, setSubmittedRequestId] = useState<string | null>(null);
  const flowBusyRef = useRef(false);
  const phoneRevisionRef = useRef(0);
  const currentRequest = verification?.currentRequest;
  const savedStep = getSavedVerificationStep({ verification, editingRequestId, submittedRequestId });
  const step = savedStep ?? formStep;
  const rejectedReason = verification?.status === 'incomplete'
    ? 'Your documents did not finish uploading. Start again to submit a complete request.'
    : currentRequest?.reviewerNote;
  const loadingPrefill = loading || retrying;
  const loadError = !loadingPrefill && !savedStep && (!verification || verificationError)
    ? verificationError || profileError || 'Could not load your verification details.'
    : null;
  const legalNameEdit = getLegalNameEditPolicy({
    isVerified: verification?.status === 'verified',
    reviewerNote: currentRequest?.reviewerNote,
    status: currentRequest?.status,
  });
  const nameParts = profile?.full_name?.trim().split(/\s+/) ?? [];
  const prefill = {
    ...emptyForm,
    barangay: profile?.barangay ?? emptyForm.barangay,
    birthdate: profile?.birthdate ?? '',
    city: profile?.city ?? emptyForm.city,
    email: profile?.email ?? user?.email ?? null,
    firstName: profile?.first_name ?? nameParts[0] ?? '',
    idType: currentRequest?.idType ?? emptyForm.idType,
    lastName: profile?.last_name ?? nameParts.slice(1).join(' '),
    phone: profile?.phone ?? '',
    servicesOrPurpose: Array.from(new Set([
      ...(preferences?.offeredServices ?? []),
      ...(preferences?.customOfferedServices ?? []),
      ...(preferences?.neededServices ?? []),
      ...(preferences?.customNeededServices ?? []),
      profile?.service_type,
    ].map((service) => service?.trim()).filter(Boolean))).join(', '),
    streetAddress: profile?.street_address ?? '',
  };
  const form = formDraft ?? prefill;
  const setForm = (update: (previous: VerificationFormState) => VerificationFormState) => {
    setFormDraft((previous) => update(previous ?? prefill));
  };
  const [contactCode, setContactCode] = useState('');
  const [contactSending, setContactSending] = useState(false);
  const [contactVerifying, setContactVerifying] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [statusType, setStatusType] = useState<ContactOtpStatusType>('info');
  const [retryAfterSeconds, setRetryAfterSeconds] = useState(0);
  const [canVerify, setCanVerify] = useState(false);
  const [deliveryStatus, setDeliveryStatus] = useState<ContactOtpDeliveryStatus | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useFocusEffect(useCallback(() => {
    void refresh();
  }, [refresh]));

  useEffect(() => {
    if (retryAfterSeconds <= 0) return;
    const timer = setInterval(() => {
      setRetryAfterSeconds((value) => Math.max(value - 1, 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [retryAfterSeconds]);

  const selectedFiles: SelectedVerificationFiles = useMemo(() => {
    return {
      certificate: form.files.find((file) => file.fileType === 'certification'),
      facePhoto: form.files.find((file) => file.fileType === 'other'),
      idBack: form.files.find((file) => file.fileType === 'id_back'),
      idFront: form.files.find((file) => file.fileType === 'id_front'),
    };
  }, [form.files]);

  const setField = (field: keyof VerificationFormState, value: string | null) => {
    setForm((previous) => ({
      ...previous,
      ...(field === 'phone' && value !== previous.phone
        ? { contactOtpChallengeId: null }
        : {}),
      [field]: value,
    }));
    if (field === 'phone' && value !== form.phone) {
      phoneRevisionRef.current += 1;
      setContactCode('');
      setStatusMessage(null);
      setStatusType('info');
      setRetryAfterSeconds(0);
      setCanVerify(false);
      setDeliveryStatus(null);
    }
  };

  /**
   * Resolves to 'code' when the resident must enter an SMS code, 'confirmed'
   * when the number was already confirmed at mobile signup (no SMS, skip the
   * code step), or null when contact verification could not start.
   */
  const sendContactCode = async (
    source: 'initial' | 'resend' = 'initial',
  ): Promise<'code' | 'confirmed' | null> => {
    if (!form.phone.trim()) {
      setStatusMessage('Enter a contact number for verification updates.');
      setStatusType('error');
      return null;
    }

    const phoneRevision = phoneRevisionRef.current;
    setContactSending(true);
    const result = await sendContactVerificationCode(form.phone);
    setContactSending(false);
    if (phoneRevision !== phoneRevisionRef.current) return null;
    if (result.error || !result.data) {
      const message = result.error ?? 'Could not send a verification code.';
      const hasUsableChallenge = Boolean(form.contactOtpChallengeId && canVerify);
      if (result.errorCode === 'unauthorized') {
        showAlert('Contact verification', message);
        return null;
      }

      if (
        (result.errorCode === 'rate_limited' ||
          result.errorCode === 'invalid_phone') &&
        !hasUsableChallenge
      ) {
        setStatusMessage(
          result.errorCode === 'rate_limited'
            ? 'Please wait before requesting another code.'
            : message,
        );
        setStatusType('error');
        setRetryAfterSeconds(result.retryAfterSeconds ?? 0);
        setCanVerify(false);
        return null;
      }

      if (!hasUsableChallenge) {
        showAlert(
          'Contact verification unavailable',
          'We could not start contact verification right now. Please try again shortly.',
        );
        return null;
      }

      setStatusMessage(message);
      setStatusType('warning');
      return 'code';
    }

    if (!result.data.canVerify) {
      showAlert('Contact verification', 'Could not start contact verification.');
      return null;
    }

    setForm((previous) => ({
      ...previous,
      contactOtpChallengeId: result.data?.challengeId ?? null,
    }));

    if ((result.data.deliveryStatus === 'auth_phone_confirmed' || result.data.deliveryStatus === 'already_verified') && result.data.verified) {
      setContactCode('');
      setRetryAfterSeconds(0);
      setCanVerify(true);
      setDeliveryStatus(result.data.deliveryStatus);
      setStatusMessage(result.data.message ?? 'Your mobile number is already confirmed.');
      setStatusType('success');
      return 'confirmed';
    }

    if (
      source === 'initial' ||
      result.data.deliveryStatus === 'sent' ||
      result.data.deliveryStatus === 'failed' ||
      result.data.deliveryStatus === 'simulated'
    ) {
      setContactCode('');
    }
    setRetryAfterSeconds(result.data.retryAfterSeconds ?? result.data.resendAfter);
    setCanVerify(result.data.canVerify);
    setDeliveryStatus(result.data.deliveryStatus);
    setStatusMessage(
      getContactOtpDeliveryMessage(
        result.data.deliveryStatus,
        form.phone,
        result.data.message,
      ),
    );
    setStatusType(getContactOtpStatusType(result.data.deliveryStatus));
    return 'code';
  };

  const changeContactCode = (value: string) => {
    setContactCode(value);
    if (statusType === 'error' && canVerify) {
      setStatusMessage(null);
      setStatusType('info');
    }
  };

  const chooseIdType = (idType: VerificationIdType) => {
    setForm((previous) => ({
      ...previous,
      files:
        idType === 'barangay_certificate'
          ? previous.files.filter((file) => file.fileType !== 'id_front' && file.fileType !== 'id_back')
          : previous.files.filter((file) => file.fileType !== 'certification'),
      idType,
    }));
  };

  const finish = () => {
    router.replace(isOnboarding ? '/(onboarding)/complete' : '/(tabs)');
  };

  const doLater = () => {
    router.replace('/(onboarding)/complete');
  };

  const goBack = () => {
    if (flowBusyRef.current) return;
    if (step === 'intro' || (isOnboarding && step === 'preflight')) {
      if (isOnboarding) {
        doLater();
        return;
      }
      router.back();
      return;
    }

    if (step === 'submitted' || step === 'success') {
      finish();
      return;
    }

    if (step === 'failure') {
      router.back();
      return;
    }

    const previousStep = getPreviousStep(step, form.idType);
    // An Auth-confirmed number never showed the code step, so back skips it.
    setStep(
      previousStep === 'code' && (deliveryStatus === 'auth_phone_confirmed' || deliveryStatus === 'already_verified')
        ? 'details'
        : previousStep,
    );
  };

  const savePickedImage = (
    fileType: VerificationUpload['fileType'],
    image: {
      fileName?: string | null;
      fileSize?: number | null;
      mimeType?: string | null;
      uri: string;
    },
  ) => {
    const nextFile: VerificationUpload = {
      fileType,
      mimeType: image.mimeType ?? 'image/jpeg',
      name: image.fileName ?? `${fileType}-${Date.now()}.jpg`,
      size: image.fileSize ?? null,
      uri: image.uri,
    };

    setForm((previous) => ({
      ...previous,
      files: [
        ...previous.files.filter((file) => file.fileType !== fileType),
        nextFile,
      ],
    }));
  };

  const pickFile = async (fileType: VerificationUpload['fileType']) => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permission.granted) {
      showAlert(
        'Upload from Gallery',
        'Photo library access is needed to choose an image. You can try again or use the camera.',
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      allowsEditing: false,
      allowsMultipleSelection: false,
      mediaTypes: ['images'],
      quality: 0.85,
    });

    if (result.canceled || !result.assets?.length) return;

    const asset = result.assets[0];
    savePickedImage(fileType, {
      fileName: asset.fileName,
      fileSize: asset.fileSize,
      mimeType: asset.mimeType,
      uri: asset.uri,
    });
  };

  const capturePhoto = (
    fileType: VerificationUpload['fileType'],
    photo: { uri: string },
  ) => {
    savePickedImage(fileType, {
      fileName: `${fileType}-${Date.now()}.jpg`,
      fileSize: null,
      mimeType: 'image/jpeg',
      uri: photo.uri,
    });
  };

  const removeFile = (fileType: VerificationUpload['fileType']) => {
    setForm((previous) => ({
      ...previous,
      files: previous.files.filter((file) => file.fileType !== fileType),
    }));
  };

  const validateStep = () => {
    if (step === 'details') {
      if (!form.firstName.trim() || !form.lastName.trim()) {
        return 'Enter your first and last name as shown on your ID.';
      }

      if (!form.birthdate.trim()) {
        return 'Enter your date of birth.';
      }

      if (!form.phone.trim()) {
        return 'Enter a contact number for verification updates.';
      }
    }

    if (step === 'certificate' && !selectedFiles.certificate) {
      return 'Upload your barangay certificate.';
    }

    if (step === 'idFront' && !selectedFiles.idFront) {
      return 'Upload the front of your ID.';
    }

    if (step === 'idBack' && !selectedFiles.idBack) {
      return 'Upload the back of your ID.';
    }

    if (step === 'facePhoto' && !selectedFiles.facePhoto) {
      return 'Upload a clear face photo.';
    }

    return null;
  };

  const continueFlow = async () => {
    if (step === 'intro') {
      setStep('preflight');
      return;
    }

    if (step === 'review') {
      setSubmitting(true);
      const result = await createVerificationRequest(form);

      if (result.error) {
        await refresh();
        showAlert('Verification request', result.error);
        return;
      }

      if (!result.data) {
        showAlert('Verification request', 'Could not submit your verification request.');
        return;
      }

      setSubmittedRequestId(result.data.id);
      setFormDraft(null);
      setStep(isOnboarding ? 'preflight' : 'intro');
      await refresh();
      return;
    }

    const validationMessage = validateStep();

    if (validationMessage) {
      showAlert('Check your details', validationMessage);
      return;
    }

    if (step === 'details') {
      const contactResult = await sendContactCode('initial');
      if (!contactResult) return;
      if (contactResult === 'confirmed') {
        // Mobile signup already confirmed this number; no second SMS.
        setStep(getNextStep('code', form.idType));
        return;
      }
    }

    if (step === 'code') {
      if (!form.contactOtpChallengeId || contactCode.length !== 6) {
        setStatusMessage('Enter the complete 6-digit code.');
        setStatusType('error');
        return;
      }

      setContactVerifying(true);
      const result = await verifyContactVerificationCode({
        challengeId: form.contactOtpChallengeId,
        code: contactCode,
      });
      setContactVerifying(false);
      if (result.error) {
        if (result.errorCode === 'unauthorized') {
          showAlert('Contact verification', result.error);
          return;
        }

        if (result.errorCode === 'invalid_code') {
          setStatusMessage('The code is incorrect. Please try again.');
          setStatusType('error');
          return;
        }

        if (
          result.errorCode === 'attempt_limit_reached' ||
          result.errorCode === 'code_expired' ||
          result.errorCode === 'challenge_consumed' ||
          result.errorCode === 'challenge_not_found'
        ) {
          setCanVerify(false);
        }
        setStatusMessage(
          result.errorCode === 'code_expired'
            ? 'This code has expired. Please request a new code.'
            : result.error,
        );
        setStatusType('error');
        return;
      }
      setDeliveryStatus('already_verified');
    }

    setStep(getNextStep(step, form.idType));
  };

  const runFlowAction = async (action: () => Promise<void>) => {
    if (flowBusyRef.current || loadingPrefill || loadError) return;
    flowBusyRef.current = true;
    try {
      await action();
    } catch {
      showAlert('Verification', 'Could not complete this step. Please try again.');
    } finally {
      setContactSending(false);
      setContactVerifying(false);
      setSubmitting(false);
      flowBusyRef.current = false;
    }
  };

  const resubmit = () => runFlowAction(async () => {
    if (!verification || !currentRequest) return;
    let nextEditingRequestId: string | null = currentRequest.id;
    if (verification.status === 'incomplete') {
      setSubmitting(true);
      const cancelled = await cancelIncompleteVerificationRequest(currentRequest.id);
      await refresh();
      if (cancelled.error) {
        showAlert('Verification request', cancelled.error);
        return;
      }
      const priorState = resolveResidentVerification(
        verification.history.filter((request) => request.id !== currentRequest.id),
        profile ?? {},
      );
      nextEditingRequestId = priorState.currentRequest?.id ?? null;
    }
    setEditingRequestId(nextEditingRequestId);
    setFormDraft(null);
    setContactCode('');
    setCanVerify(false);
    setStatusMessage(null);
    setDeliveryStatus(null);
    setRetryAfterSeconds(0);
    setStep('preflight');
  });

  const retry = async () => {
    setRetrying(true);
    try {
      await refresh();
    } finally {
      setRetrying(false);
    }
  };

  return (
    <FigmaVerificationFlow
      contactCode={contactCode}
      contactCanVerify={canVerify}
      contactDeliveryStatus={deliveryStatus}
      contactSending={contactSending}
      contactStatusMessage={statusMessage}
      contactStatusType={statusType}
      contactVerifying={contactVerifying}
      files={selectedFiles}
      form={form}
      loadingPrefill={loadingPrefill}
      legalNameEdit={legalNameEdit}
      latestRequestStatus={currentRequest?.status}
      history={verification?.history}
      loadError={loadError}
      onRetry={retry}
      rejectedReason={rejectedReason}
      step={step}
      submitting={submitting}
      onBack={goBack}
      onChangeContactCode={changeContactCode}
      onChangeField={setField}
      onChooseIdType={chooseIdType}
      onCapturePhoto={capturePhoto}
      onContinue={() => void runFlowAction(continueFlow)}
      mode={mode}
      onContinueBrowsing={() => router.back()}
      onDoLater={doLater}
      onPickFile={pickFile}
      onProceedHome={finish}
      onUseDifferentIdType={() => setStep('idType')}
      onRemoveFile={removeFile}
      onResendContactCode={() => {
        if (retryAfterSeconds !== 0) return;
        void runFlowAction(async () => {
          if (await sendContactCode('resend') === 'confirmed') setStep(getNextStep('code', form.idType));
        });
      }}
      onResubmit={resubmit}
      onViewProfile={() => router.replace('/(tabs)/profile')}
      retryAfterSeconds={retryAfterSeconds}
    />
  );
}

function getContactOtpDeliveryMessage(
  deliveryStatus: ContactOtpDeliveryStatus,
  phone: string,
  serverMessage?: string,
) {
  if (deliveryStatus === 'sent') {
    return `We sent a verification code to ${phone.trim()}.`;
  }
  if (
    deliveryStatus === 'already_sent' ||
    deliveryStatus === 'rate_limited_existing_challenge'
  ) {
    return 'A code was already sent. Please enter it below. You may request a new code later.';
  }
  if (deliveryStatus === 'failed') {
    return serverMessage ?? 'SMS could not be sent. Request another code after the wait shown here.';
  }
  if (deliveryStatus === 'auth_phone_confirmed') {
    return 'Your mobile number is already confirmed.';
  }
  return serverMessage ?? 'A verification challenge is ready.';
}

function getContactOtpStatusType(
  deliveryStatus: ContactOtpDeliveryStatus,
): ContactOtpStatusType {
  if (deliveryStatus === 'sent' || deliveryStatus === 'auth_phone_confirmed' || deliveryStatus === 'already_verified') return 'success';
  if (deliveryStatus === 'failed') return 'warning';
  return 'info';
}

function getNextStep(
  step: VerificationFlowStep,
  idType: VerificationIdType,
): VerificationFlowStep {
  if (step === 'preflight') return 'details';
  if (step === 'details') return 'code';
  // Barangay Certificate is the default document (DEC-103), so the scan opens
  // directly. "Use a different ID type" on the scan screen opens the chooser.
  if (step === 'code') return idType === 'barangay_certificate' ? 'certificate' : 'idFront';
  if (step === 'idType') return idType === 'barangay_certificate' ? 'certificate' : 'idFront';
  if (step === 'certificate') return 'facePhoto';
  if (step === 'idFront') return 'idBack';
  if (step === 'idBack') return 'facePhoto';
  if (step === 'facePhoto') return 'review';
  return 'intro';
}

function getPreviousStep(
  step: VerificationFlowStep,
  idType: VerificationIdType,
): VerificationFlowStep {
  if (step === 'preflight') return 'intro';
  if (step === 'details') return 'preflight';
  if (step === 'code') return 'details';
  // The chooser is opened from a scan screen, so backing out returns there.
  if (step === 'idType') return idType === 'barangay_certificate' ? 'certificate' : 'idFront';
  if (step === 'certificate') return 'code';
  if (step === 'idFront') return 'code';
  if (step === 'idBack') return 'idFront';
  if (step === 'facePhoto') return idType === 'barangay_certificate' ? 'certificate' : 'idBack';
  if (step === 'review') return 'facePhoto';
  return 'intro';
}
