import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import DateTimePicker from '@/components/DateTimePicker';
import { Skeleton } from '@/components/Skeleton';
import { color, radius } from '@/constants/theme';
import type { LegalNameEditPolicy } from '@/types/legal-name.types';
import type {
  ContactOtpDeliveryStatus,
  ContactOtpStatusType,
  CreateVerificationRequestInput,
} from '@/types/verification.types';
import { formatLocalDate, parseLocalDate } from '@/utils/date-time';

import { CenteredTitle, InfoNote, type MaterialIconName } from './VerificationLayout';

export function DetailsScreen({
  contactStatusMessage,
  contactStatusType,
  form,
  legalNameEdit,
  loading,
  onChangeField,
}: {
  contactStatusMessage: string | null;
  contactStatusType: ContactOtpStatusType;
  form: CreateVerificationRequestInput;
  legalNameEdit: LegalNameEditPolicy;
  loading: boolean;
  onChangeField: (field: keyof CreateVerificationRequestInput, value: string | null) => void;
}) {
  const [showDatePicker, setShowDatePicker] = useState(false);
  const selectedDate = parseLocalDate(form.birthdate ?? '') ?? new Date(2000, 0, 1);
  const canEditName = legalNameEdit.canEdit;

  const onDateChange = (date: Date) => {
    setShowDatePicker(false);
    onChangeField('birthdate', formatLocalDate(date));
  };

  return (
    <>
      <CenteredTitle
        subtitle="We use these details for barangay verification and support."
        title="Confirm Account Details"
      />
      <View style={styles.formBlock}>
        {loading ? (
          <View style={styles.prefillSkeleton}>
            <Skeleton height={14} width={88} />
            <Skeleton height={46} width="100%" borderRadius={12} />
            <Skeleton height={14} width={84} />
            <Skeleton height={46} width="100%" borderRadius={12} />
            <Skeleton height={14} width={112} />
            <Skeleton height={46} width="100%" borderRadius={12} />
          </View>
        ) : (
          <>
            <VerificationInput
              editable={canEditName}
              label="First Name"
              onChangeText={(value) => onChangeField('firstName', value)}
              value={form.firstName}
            />
            <VerificationInput
              editable={canEditName}
              label="Last Name"
              onChangeText={(value) => onChangeField('lastName', value)}
              value={form.lastName}
            />
            <DateField
              onPress={() => setShowDatePicker(true)}
              value={form.birthdate}
            />
            {showDatePicker ? (
              <DateTimePicker
                label="Date of Birth"
                maximumDate={new Date()}
                mode="date"
                onSelect={onDateChange}
                onDismiss={() => setShowDatePicker(false)}
                value={selectedDate}
              />
            ) : null}
            <NameStatusNote policy={legalNameEdit} />
            <VerificationInput
              keyboardType="phone-pad"
              label="Phone Number"
              onChangeText={(value) => onChangeField('phone', value)}
              value={form.phone}
            />
            {contactStatusMessage ? (
              <ContactStatusBanner
                deliveryStatus={null}
                message={contactStatusMessage}
                type={contactStatusType}
              />
            ) : null}
            <InfoNote text="Used for verification updates, support, and account recovery. Not shown publicly." />
          </>
        )}
      </View>
    </>
  );
}

function DateField({ onPress, value }: { onPress: () => void; value: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={styles.inputField}>
      {value ? <Text style={styles.inputLabel}>Date of Birth</Text> : null}
      <View style={styles.dateFieldRow}>
        <Text style={[styles.dateText, !value && styles.datePlaceholder]}>
          {value || 'Date of Birth'}
        </Text>
        <MaterialIcons color="#AFAFAF" name="calendar-today" size={22} />
      </View>
    </Pressable>
  );
}

export function CodeScreen({
  canVerify,
  contactCode,
  deliveryStatus,
  phone,
  statusMessage,
  statusType,
  onChangeContactCode,
  onResend,
  retryAfterSeconds,
}: {
  canVerify: boolean;
  contactCode: string;
  deliveryStatus: ContactOtpDeliveryStatus | null;
  phone: string;
  statusMessage: string | null;
  statusType: ContactOtpStatusType;
  onChangeContactCode: (value: string) => void;
  onResend: () => void;
  retryAfterSeconds: number;
}) {
  const inputRef = useRef<TextInput>(null);
  const digits = contactCode.padEnd(6, ' ').slice(0, 6).split('');
  const hasError = statusType === 'error' && Boolean(statusMessage);

  return (
    <View style={styles.codeScreen}>
      <Text style={styles.largeTitle}>Enter the code</Text>
      <Text style={styles.codeSubtitle}>Enter the 6-digit code for {phone.trim()}.</Text>
      {statusMessage && !hasError ? (
        <ContactStatusBanner
          deliveryStatus={deliveryStatus}
          message={statusMessage}
          type={statusType}
        />
      ) : null}
      <View style={styles.resendBlock}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: retryAfterSeconds > 0 }}
          disabled={retryAfterSeconds > 0}
          onPress={onResend}>
          <Text
            style={[
              styles.resendText,
              retryAfterSeconds > 0 && styles.resendTextDisabled,
            ]}>
            {canVerify ? 'Resend code' : 'Request new code'}
          </Text>
        </Pressable>
        {retryAfterSeconds > 0 ? (
          <Text style={styles.retryText}>
            You can request a new code in {retryAfterSeconds} seconds.
          </Text>
        ) : null}
      </View>
      <Pressable
        accessibilityLabel="Enter verification code"
        accessibilityRole="button"
        onPress={() => inputRef.current?.focus()}
        style={styles.otpRow}>
        {digits.map((digit, index) => (
          <View
            key={index}
            style={[styles.otpBox, index === Math.min(contactCode.length, 5) && styles.otpBoxActive]}>
            <Text style={styles.otpText}>{digit.trim()}</Text>
          </View>
        ))}
      </Pressable>
      {hasError ? (
        <Text accessibilityLiveRegion="polite" style={styles.otpErrorText}>
          {statusMessage}
        </Text>
      ) : null}
      <TextInput
        accessibilityLabel="Verification code"
        keyboardType="number-pad"
        maxLength={6}
        onChangeText={(value) => onChangeContactCode(value.replace(/\D/g, '').slice(0, 6))}
        ref={inputRef}
        style={styles.hiddenCodeInput}
        value={contactCode}
      />
    </View>
  );
}

function ContactStatusBanner({
  deliveryStatus,
  message,
  type,
}: {
  deliveryStatus: ContactOtpDeliveryStatus | null;
  message: string;
  type: ContactOtpStatusType;
}) {
  return (
    <View
      accessibilityLiveRegion="polite"
      style={[
        styles.contactStatusBanner,
        type === 'success' && styles.contactStatusBannerSuccess,
        type === 'warning' && styles.contactStatusBannerWarning,
        type === 'error' && styles.contactStatusBannerError,
      ]}>
      <MaterialIcons
        color={getContactStatusColor(type)}
        name={getContactStatusIcon(type, deliveryStatus)}
        size={22}
      />
      <Text style={styles.contactStatusText}>{message}</Text>
    </View>
  );
}

function getContactStatusColor(type: ContactOtpStatusType) {
  if (type === 'success') return '#2F7D32';
  if (type === 'warning') return color.warning;
  if (type === 'error') return color.danger;
  return color.verificationBlue;
}

function getContactStatusIcon(
  type: ContactOtpStatusType,
  deliveryStatus: ContactOtpDeliveryStatus | null,
): MaterialIconName {
  if (type === 'success') return 'check-circle';
  if (type === 'warning') return 'warning-amber';
  if (type === 'error') return 'error-outline';
  if (
    deliveryStatus === 'already_sent' ||
    deliveryStatus === 'rate_limited_existing_challenge'
  ) {
    return 'schedule';
  }
  return 'info-outline';
}

function VerificationInput({
  editable = true,
  keyboardType,
  label,
  onChangeText,
  value,
}: {
  editable?: boolean;
  keyboardType?: 'default' | 'phone-pad';
  label: string;
  onChangeText: (value: string) => void;
  value: string;
}) {
  return (
    <View style={styles.inputField}>
      {value ? <Text style={styles.inputLabel}>{label}</Text> : null}
      <TextInput
        editable={editable}
        keyboardType={keyboardType}
        onChangeText={onChangeText}
        placeholder={label}
        placeholderTextColor="#AFAFAF"
        style={[styles.textInput, !editable && styles.textInputLocked]}
        value={value}
      />
    </View>
  );
}

function NameStatusNote({ policy }: { policy: LegalNameEditPolicy }) {
  if (policy.state === 'draft') {
    return <Text style={styles.inlineHelp}>{policy.message}</Text>;
  }

  const isVerified = policy.state === 'verified';
  const iconName: MaterialIconName = policy.canEdit ? 'info-outline' : isVerified ? 'verified-user' : 'lock';
  const iconColor = policy.canEdit ? color.verificationBlue : isVerified ? color.success : color.textSubtle;

  return (
    <View style={styles.nameStatusNote}>
      <MaterialIcons color={iconColor} name={iconName} size={16} />
      <Text style={styles.nameStatusText}>
        {isVerified ? <Text style={styles.nameStatusTitle}>Verified name. </Text> : null}
        {policy.message}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  formBlock: {
    gap: 12,
    paddingHorizontal: 19,
    paddingTop: 16,
  },
  inputField: {
    borderColor: '#AFAFAF',
    borderRadius: 12,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 46,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  inputLabel: {
    color: '#AFAFAF',
    fontFamily: 'Satoshi-Regular',
    fontSize: 10,
    lineHeight: 12,
  },
  textInput: {
    color: color.text,
    fontFamily: 'Satoshi-Regular',
    fontSize: 16,
    lineHeight: 20,
    minHeight: 24,
    padding: 0,
  },
  textInputLocked: {
    color: color.textMuted,
  },
  dateFieldRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    minHeight: 24,
  },
  dateText: {
    color: color.text,
    fontFamily: 'Satoshi-Regular',
    fontSize: 16,
    lineHeight: 20,
  },
  datePlaceholder: {
    color: '#AFAFAF',
  },
  inlineHelp: {
    color: color.textMuted,
    fontFamily: 'Satoshi-Regular',
    fontSize: 11,
    lineHeight: 15,
    paddingHorizontal: 3,
  },
  nameStatusNote: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 3,
  },
  nameStatusText: {
    color: color.textMuted,
    flex: 1,
    fontFamily: 'Satoshi-Regular',
    fontSize: 11,
    lineHeight: 15,
  },
  nameStatusTitle: {
    color: color.text,
    fontFamily: 'Satoshi-Medium',
  },
  prefillSkeleton: {
    gap: 12,
  },
  codeScreen: {
    paddingHorizontal: 18,
    paddingTop: 56,
  },
  largeTitle: {
    color: color.text,
    fontFamily: 'Satoshi-Black',
    fontSize: 24,
    lineHeight: 39,
  },
  codeSubtitle: {
    color: color.textMuted,
    fontFamily: 'Satoshi-Light',
    fontSize: 13,
    lineHeight: 20,
  },
  contactStatusBanner: {
    alignItems: 'center',
    backgroundColor: color.primarySoft,
    borderRadius: radius.lg,
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
    padding: 14,
  },
  contactStatusBannerSuccess: {
    backgroundColor: color.successSoft,
  },
  contactStatusBannerWarning: {
    backgroundColor: color.warningSoft,
  },
  contactStatusBannerError: {
    backgroundColor: color.dangerSoft,
  },
  contactStatusText: {
    color: color.textMuted,
    flex: 1,
    fontFamily: 'Satoshi-Regular',
    fontSize: 12,
    lineHeight: 18,
  },
  resendBlock: {
    alignItems: 'flex-start',
    gap: 2,
    marginTop: 10,
  },
  resendText: {
    color: color.primary,
    fontFamily: 'Satoshi-Bold',
    fontSize: 13,
    lineHeight: 20,
  },
  resendTextDisabled: {
    color: color.textSubtle,
  },
  retryText: {
    color: color.textMuted,
    fontFamily: 'Satoshi-Regular',
    fontSize: 11,
    fontVariant: ['tabular-nums'],
    lineHeight: 16,
  },
  otpRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 36,
    justifyContent: 'center',
    width: '100%',
  },
  otpErrorText: {
    color: color.danger,
    fontFamily: 'Satoshi-Regular',
    fontSize: 12,
    lineHeight: 18,
    marginTop: 10,
    textAlign: 'center',
  },
  otpBox: {
    alignItems: 'center',
    borderColor: '#D5D7DA',
    borderRadius: 10,
    borderWidth: 1,
    flex: 1,
    height: 54,
    justifyContent: 'center',
    maxWidth: 47,
    minWidth: 38,
  },
  otpBoxActive: {
    borderColor: color.accentYellow,
  },
  otpText: {
    color: color.text,
    fontFamily: 'Satoshi-Bold',
    fontSize: 18,
    lineHeight: 24,
  },
  hiddenCodeInput: {
    color: 'transparent',
    height: 1,
    opacity: 0.01,
    width: 1,
  },
});
