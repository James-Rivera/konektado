import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { CameraView, useCameraPermissions, type CameraCapturedPicture } from 'expo-camera';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { color } from '@/constants/theme';
import type { VerificationUpload } from '@/types/onboarding.types';
import type { VerificationIdType } from '@/types/verification.types';

import {
  CenteredTitle,
  PrimaryButton,
  SecondaryButton,
  TopHeader,
  verificationSharedStyles,
  type MaterialIconName,
} from './VerificationLayout';

export type CapturedVerificationPhoto = Pick<CameraCapturedPicture, 'uri'>;

const idTypeOptions: {
  description: string;
  icon: MaterialIconName;
  title: string;
  value: VerificationIdType;
}[] = [
  {
    description: 'Recommended document',
    icon: 'workspace-premium',
    title: 'Barangay Certificate',
    value: 'barangay_certificate',
  },
  {
    description: 'Allowed fallback if you do not have a barangay certificate.',
    icon: 'badge',
    title: 'National ID',
    value: 'national_id',
  },
  {
    description: 'Allowed fallback if you do not have a barangay certificate.',
    icon: 'directions-car',
    title: "Driver's License",
    value: 'drivers_license',
  },
  {
    description: 'Allowed fallback if you do not have a barangay certificate.',
    icon: 'article',
    title: 'Passport',
    value: 'passport',
  },
];

export const idTypeLabels: Record<VerificationIdType, string> = {
  barangay_certificate: 'Barangay Certificate',
  national_id: 'National ID',
  drivers_license: "Driver's License",
  passport: 'Passport',
};

export function IdTypeScreen({
  selectedIdType,
  onChooseIdType,
}: {
  selectedIdType: VerificationIdType;
  onChooseIdType: (idType: VerificationIdType) => void;
}) {
  return (
    <>
      <CenteredTitle
        subtitle="Upload your barangay certificate or another valid ID."
        title="Document to submit"
      />
      <View style={styles.idOptions}>
        {idTypeOptions.map((option) => (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: selectedIdType === option.value }}
            key={option.value}
            onPress={() => onChooseIdType(option.value)}
            style={[
              styles.idOption,
              selectedIdType === option.value && styles.idOptionSelected,
            ]}>
            <MaterialIcons color={color.verificationBlue} name={option.icon} size={34} />
            <View style={styles.idOptionCopy}>
              <Text style={verificationSharedStyles.cardTitle}>{option.title}</Text>
              <Text style={verificationSharedStyles.cardDescription}>{option.description}</Text>
            </View>
          </Pressable>
        ))}
      </View>
    </>
  );
}

export function getDocumentScanCopy(idType: VerificationIdType, side?: 'back' | 'front') {
  if (idType === 'barangay_certificate') {
    return {
      reminder: 'Make sure the name and details are readable.',
      subtitle: 'Place the certificate inside the frame.',
      title: 'Scan Certificate',
    };
  }

  const label = idTypeLabels[idType];

  return {
    reminder: 'Make sure the name and photo are readable.',
    subtitle: 'Place the document inside the frame.',
    title: side === 'back' ? `Scan ${label} back` : `Scan ${label}`,
  };
}

export function CaptureScreen({
  file,
  frame,
  progress,
  reminder,
  secondaryLink,
  subtitle,
  title,
  onBack,
  onCapture,
  onContinue,
  onRemove,
  onUpload,
}: {
  file?: VerificationUpload;
  frame: 'face' | 'landscape' | 'portrait';
  progress: number;
  reminder: string;
  /** Figma "Use a different ID type" link under the scan frame. */
  secondaryLink?: { label: string; onPress: () => void };
  subtitle: string;
  title: string;
  onBack: () => void;
  onCapture: (photo: CapturedVerificationPhoto) => void;
  onContinue: () => void;
  onRemove: () => void;
  onUpload: () => void;
}) {
  const cameraRef = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [captureLoading, setCaptureLoading] = useState(false);
  // A latch for "have we already asked", never rendered. A ref rather than
  // state, so asking for the camera does not also schedule a re-render.
  const requestedPermissionRef = useRef(false);
  const needsFrontCamera = frame === 'face';
  const cameraGranted = Boolean(permission?.granted);
  const cameraBlocked = Boolean(permission && !permission.granted && !permission.canAskAgain);
  const canUseCamera = !file && cameraGranted && !cameraError;

  useEffect(() => {
    if (file || requestedPermissionRef.current || !permission || permission.granted || !permission.canAskAgain) {
      return;
    }

    requestedPermissionRef.current = true;
    void requestPermission();
  }, [file, permission, requestPermission]);

  const tryCameraAgain = async () => {
    setCameraError(null);
    setCameraReady(false);
    await requestPermission();
  };

  const capture = async () => {
    if (!canUseCamera || !cameraReady || captureLoading) return;

    setCaptureLoading(true);
    try {
      const photo = await cameraRef.current?.takePictureAsync({ quality: 0.85 });
      if (photo?.uri) {
        onCapture(photo);
      }
    } catch {
      setCameraError('Camera preview is unavailable. Check camera settings or upload from gallery.');
    } finally {
      setCaptureLoading(false);
    }
  };

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.darkSafeArea}>
      <View style={styles.darkScreen}>
        <TopHeader dark onBack={onBack} progress={progress} />
        <View style={styles.cameraStage}>
          {file ? (
            <Image source={{ uri: file.uri }} style={styles.cameraPreview} />
          ) : cameraGranted ? (
            <CameraView
              ref={cameraRef}
              active={!file}
              facing={needsFrontCamera ? 'front' : 'back'}
              mode="picture"
              onCameraReady={() => setCameraReady(true)}
              onMountError={(error) => {
                setCameraReady(false);
                setCameraError(error.message || 'Camera preview is unavailable.');
              }}
              style={styles.cameraPreview}
            />
          ) : null}
          <View style={styles.cameraScrim} />
          <View style={styles.cameraContent}>
            <Text style={styles.cameraTitle}>{title}</Text>
            <Text style={styles.cameraSubtitle}>{subtitle}</Text>
            {canUseCamera || file ? (
              <View
                style={[
                  styles.captureFrame,
                  frame === 'portrait' && styles.captureFramePortrait,
                  frame === 'face' && styles.captureFrameFace,
                ]}>
                {file ? (
                  <View style={styles.uploadedBadge}>
                    <MaterialIcons color={color.brandYellow} name="check-circle" size={28} />
                    <Text style={styles.uploadedText}>Ready to review</Text>
                  </View>
                ) : !cameraReady ? (
                  <ActivityIndicator color={color.brandYellow} size="small" />
                ) : null}
              </View>
            ) : (
              <CameraFallback
                blocked={cameraBlocked}
                error={cameraError}
                onTryAgain={tryCameraAgain}
                onUpload={onUpload}
              />
            )}
            <Text style={styles.reminderTitle}>Reminder</Text>
            <Text style={styles.reminderText}>{reminder}</Text>
            {file ? <Text style={styles.fileName} numberOfLines={1}>{file.name}</Text> : null}
            {secondaryLink && !file ? (
              <Pressable
                accessibilityRole="button"
                hitSlop={8}
                onPress={secondaryLink.onPress}
                style={({ pressed }) => [styles.secondaryLink, pressed && verificationSharedStyles.pressed]}>
                <Text style={styles.secondaryLinkText}>{secondaryLink.label}</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
        <View style={styles.darkFooter}>
          <PrimaryButton
            disabled={!file && (!canUseCamera || !cameraReady || captureLoading)}
            label={file ? 'Continue' : captureLoading ? 'Capturing...' : 'Capture'}
            loading={captureLoading}
            onPress={file ? onContinue : capture}
          />
          <SecondaryButton
            dark
            label={file ? 'Remove upload' : 'Upload from Gallery'}
            onPress={file ? onRemove : onUpload}
          />
        </View>
      </View>
    </SafeAreaView>
  );
}

function CameraFallback({
  blocked,
  error,
  onTryAgain,
  onUpload,
}: {
  blocked: boolean;
  error: string | null;
  onTryAgain: () => void;
  onUpload: () => void;
}) {
  return (
    <View style={styles.cameraFallback}>
      <MaterialIcons color={color.brandYellow} name="photo-camera" size={34} />
      <Text style={styles.cameraFallbackTitle}>
        {error ? 'Camera preview unavailable' : 'Camera access needed'}
      </Text>
      <Text style={styles.cameraFallbackText}>
        {error || 'Camera access is needed to scan your document.'}
        {blocked ? ' You can enable camera permission in device settings or upload from gallery.' : ''}
      </Text>
      <View style={styles.cameraFallbackActions}>
        <Pressable
          accessibilityRole="button"
          onPress={onTryAgain}
          style={({ pressed }) => [styles.cameraFallbackButton, pressed && verificationSharedStyles.pressed]}>
          <Text style={styles.cameraFallbackButtonText}>Try again</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={onUpload}
          style={({ pressed }) => [
            styles.cameraFallbackButton,
            styles.cameraFallbackButtonFilled,
            pressed && verificationSharedStyles.pressed,
          ]}>
          <Text style={[styles.cameraFallbackButtonText, styles.cameraFallbackButtonTextFilled]}>
            Upload from Gallery
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  darkSafeArea: {
    backgroundColor: '#090909',
    flex: 1,
  },
  darkScreen: {
    backgroundColor: '#090909',
    flex: 1,
  },
  idOptions: {
    gap: 11,
    paddingHorizontal: 12,
    paddingTop: 20,
  },
  idOption: {
    alignItems: 'center',
    borderColor: '#FFF0F0',
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 10,
    minHeight: 71,
    padding: 16,
  },
  idOptionSelected: {
    backgroundColor: '#ECF4FF',
    borderColor: color.verificationBlue,
  },
  idOptionCopy: {
    flex: 1,
    gap: 2,
  },
  cameraStage: {
    alignItems: 'center',
    backgroundColor: '#090909',
    flex: 1,
    overflow: 'hidden',
  },
  cameraPreview: {
    bottom: 0,
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  cameraScrim: {
    backgroundColor: 'rgba(9, 9, 9, 0.28)',
    bottom: 0,
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  cameraContent: {
    alignItems: 'center',
    flex: 1,
    paddingHorizontal: 15,
    paddingTop: 58,
    width: '100%',
  },
  cameraTitle: {
    color: color.white,
    fontFamily: 'Satoshi-Bold',
    fontSize: 21,
    lineHeight: 28,
    textAlign: 'center',
  },
  cameraSubtitle: {
    color: color.white,
    fontFamily: 'Satoshi-Regular',
    fontSize: 13,
    lineHeight: 18,
    marginTop: 6,
    maxWidth: 292,
    textAlign: 'center',
  },
  captureFrame: {
    alignItems: 'center',
    borderColor: color.brandYellow,
    borderRadius: 24,
    borderStyle: 'dashed',
    borderWidth: 2,
    height: 210,
    justifyContent: 'center',
    marginTop: 42,
    width: '100%',
  },
  captureFramePortrait: {
    height: 315,
    marginTop: 34,
    width: 242,
  },
  captureFrameFace: {
    borderRadius: 145,
    height: 343,
    marginTop: 34,
    width: 290,
  },
  uploadedBadge: {
    alignItems: 'center',
    backgroundColor: 'rgba(9, 9, 9, 0.45)',
    borderRadius: 14,
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  uploadedText: {
    color: color.white,
    fontFamily: 'Satoshi-Bold',
    fontSize: 13,
    lineHeight: 18,
  },
  reminderTitle: {
    color: color.white,
    fontFamily: 'Satoshi-Black',
    fontSize: 12,
    lineHeight: 16,
    marginTop: 24,
    textAlign: 'center',
  },
  reminderText: {
    color: color.white,
    fontFamily: 'Satoshi-Medium',
    fontSize: 12,
    lineHeight: 16,
    textAlign: 'center',
  },
  secondaryLink: {
    alignItems: 'center',
    marginTop: 12,
    minHeight: 32,
    justifyContent: 'center',
  },
  secondaryLinkText: {
    color: color.brandYellow,
    fontFamily: 'Satoshi-Bold',
    fontSize: 14,
    lineHeight: 20,
    textDecorationLine: 'underline',
  },
  fileName: {
    color: color.white,
    fontFamily: 'Satoshi-Regular',
    fontSize: 11,
    lineHeight: 16,
    marginTop: 8,
    maxWidth: 320,
  },
  cameraFallback: {
    alignItems: 'center',
    backgroundColor: 'rgba(9, 9, 9, 0.58)',
    borderColor: 'rgba(255, 255, 255, 0.25)',
    borderRadius: 18,
    borderWidth: 1,
    gap: 8,
    marginTop: 42,
    padding: 18,
    width: '100%',
  },
  cameraFallbackTitle: {
    color: color.white,
    fontFamily: 'Satoshi-Bold',
    fontSize: 15,
    lineHeight: 20,
    textAlign: 'center',
  },
  cameraFallbackText: {
    color: 'rgba(255, 255, 255, 0.82)',
    fontFamily: 'Satoshi-Regular',
    fontSize: 12,
    lineHeight: 17,
    textAlign: 'center',
  },
  cameraFallbackActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
    width: '100%',
  },
  cameraFallbackButton: {
    alignItems: 'center',
    borderColor: 'rgba(255, 255, 255, 0.42)',
    borderRadius: 12,
    borderWidth: 1,
    flex: 1,
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  cameraFallbackButtonFilled: {
    backgroundColor: color.white,
    borderColor: color.white,
  },
  cameraFallbackButtonText: {
    color: color.white,
    fontFamily: 'Satoshi-Bold',
    fontSize: 11,
    lineHeight: 16,
    textAlign: 'center',
  },
  cameraFallbackButtonTextFilled: {
    color: color.text,
  },
  darkFooter: {
    backgroundColor: '#090909',
    gap: 20,
    paddingHorizontal: 17,
    paddingTop: 22,
    paddingBottom: 24,
  },
});
