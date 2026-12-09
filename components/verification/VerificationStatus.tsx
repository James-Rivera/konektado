import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { color } from '@/constants/theme';
import type { VerificationStatus, VerificationSummary } from '@/types/verification.types';
import { getVerificationReturnMessage } from '@/utils/resident-verification';

import {
  FooterStack,
  InfoNote,
  LightFrame,
  PrimaryButton,
  ReviewLine,
  ReviewSection,
  SecondaryButton,
  type MaterialIconName,
} from './VerificationLayout';

const verificationHistoryLabels: Record<VerificationStatus, string> = {
  approved: 'Approved',
  cancelled: 'Cancelled',
  needs_more_info: 'Needs correction',
  pending: 'Pending review',
  rejected: 'Rejected',
  skipped: 'Skipped',
};

export function VerificationHistory({ history }: { history: VerificationSummary[] }) {
  if (history.length === 0) return null;

  return (
    <View style={styles.history}>
      <ReviewSection title="Verification history">
        {history.map((request) => (
          <ReviewLine
            key={request.id}
            label={request.status === 'pending' && request.uploadComplete === false
              ? 'Upload incomplete'
              : verificationHistoryLabels[request.status]}
            value={[
              new Date(request.reviewedAt ?? request.createdAt).toLocaleDateString(),
              request.reviewerNote?.trim(),
            ].filter(Boolean).join('\n')}
          />
        ))}
      </ReviewSection>
    </View>
  );
}

/**
 * Replaces the Figma "Verifying your information" and "You're verified!"
 * frames (1493:3063, 1493:3123). Those implied automated ID reading,
 * authenticity checks, and selfie matching, followed by instant approval.
 * Konektado has none of that: barangay staff review every request by hand. So
 * this screen reuses the Figma checklist layout to show the real status
 * instead, and says plainly what the resident can do while they wait.
 */
export function SubmittedScreen() {
  return (
    <>
      <View style={styles.resultIntro}>
        <MaterialIcons color={color.accentYellow} name="hourglass-top" size={72} />
        <View style={styles.resultCopy}>
          <Text style={styles.resultTitle}>Submitted for review</Text>
          <Text style={styles.resultSubtitle}>
            Barangay staff check every request by hand. We will notify you once it is reviewed.
          </Text>
        </View>
      </View>
      <View style={styles.timeline}>
        <TimelineRow state="done" text="Details and contact number confirmed" />
        <TimelineRow state="done" text="Document and selfie submitted" />
        <TimelineRow state="active" text="Barangay review" />
        <TimelineRow state="todo" text="Approved: messaging, posting, and saving unlock" />
      </View>
      <View style={styles.resultBody}>
        <InfoNote text="You can browse jobs and services now. We will notify you when your verification is approved." />
      </View>
    </>
  );
}

function TimelineRow({ state, text }: { state: 'active' | 'done' | 'todo'; text: string }) {
  return (
    <View style={styles.timelineRow}>
      {state === 'done' ? (
        <MaterialIcons color="#2F9E44" name="check" size={20} />
      ) : state === 'active' ? (
        <ActivityIndicator color={color.accentYellow} size="small" />
      ) : (
        <View style={styles.timelineTodo} />
      )}
      <Text style={[styles.timelineText, state === 'todo' && styles.timelineTextMuted]}>{text}</Text>
    </View>
  );
}

export function ResultScreen({
  danger,
  history,
  icon,
  iconColor,
  note,
  noteTitle,
  primaryLabel,
  secondaryLabel,
  subtitle,
  title,
  onBack,
  onPrimary,
  onSecondary,
}: {
  danger?: boolean;
  history: VerificationSummary[];
  icon: MaterialIconName;
  iconColor: string;
  note: string;
  noteTitle?: string;
  primaryLabel: string;
  secondaryLabel?: string;
  subtitle: string;
  title: string;
  onBack: () => void;
  onPrimary: () => void;
  onSecondary?: () => void;
}) {
  return (
    <LightFrame
      footer={
        <FooterStack>
          <PrimaryButton label={primaryLabel} onPress={onPrimary} />
          {secondaryLabel && onSecondary ? (
            <SecondaryButton label={secondaryLabel} onPress={onSecondary} />
          ) : null}
        </FooterStack>
      }
      onBack={onBack}>
      <View style={styles.resultIntro}>
        <MaterialIcons color={iconColor} name={icon} size={82} />
        <View style={styles.resultCopy}>
          <Text style={styles.resultTitle}>{title}</Text>
          <Text style={styles.resultSubtitle}>{subtitle}</Text>
        </View>
      </View>
      <View style={styles.resultBody}>
        <View style={[styles.statusCard, danger && styles.statusCardDanger]}>
          {noteTitle ? <Text style={styles.statusTitle}>{noteTitle}</Text> : null}
          <Text style={styles.statusText}>{note}</Text>
        </View>
      </View>
      <VerificationHistory history={history} />
    </LightFrame>
  );
}

export function getFailureCopy(status: VerificationStatus | null | undefined, reviewerNote: string | null | undefined) {
  if (status === 'pending') {
    return {
      note: reviewerNote || 'Your documents did not finish uploading. Please start again.',
      noteTitle: 'Upload incomplete',
      primaryLabel: 'Start again',
      subtitle: 'Your request has not reached barangay review',
      title: 'Upload incomplete',
    };
  }
  if (status === 'rejected') {
    return {
      note: getVerificationReturnMessage('rejected', reviewerNote),
      noteTitle: 'Reason for rejection',
      primaryLabel: 'Resubmit documents',
      subtitle: 'Barangay staff could not verify this submission',
      title: 'Verification Rejected',
    };
  }

  return {
    note: getVerificationReturnMessage('needs_more_info', reviewerNote),
    noteTitle: 'Reason for correction',
    primaryLabel: 'Correct and resubmit',
    subtitle: 'Barangay staff returned this request for correction',
    title: 'Needs Correction',
  };
}

const styles = StyleSheet.create({
  timeline: {
    gap: 0,
    paddingHorizontal: 24,
    paddingTop: 24,
  },
  timelineRow: {
    alignItems: 'center',
    borderBottomColor: color.border,
    borderBottomWidth: 1,
    flexDirection: 'row',
    gap: 12,
    minHeight: 48,
  },
  timelineTodo: {
    borderColor: color.textSubtle,
    borderRadius: 10,
    borderWidth: 1.5,
    height: 18,
    marginHorizontal: 1,
    width: 18,
  },
  timelineText: {
    color: color.text,
    flex: 1,
    fontFamily: 'Satoshi-Medium',
    fontSize: 14,
    lineHeight: 20,
  },
  timelineTextMuted: {
    color: color.textMuted,
  },
  resultIntro: {
    alignItems: 'center',
    gap: 28,
    paddingHorizontal: 18,
    paddingTop: 72,
  },
  resultCopy: {
    alignItems: 'center',
    gap: 8,
  },
  resultTitle: {
    color: color.text,
    fontFamily: 'Satoshi-Black',
    fontSize: 20,
    lineHeight: 26,
    textAlign: 'center',
  },
  resultSubtitle: {
    color: color.text,
    fontFamily: 'Satoshi-Regular',
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
  },
  resultBody: {
    paddingHorizontal: 19,
    paddingTop: 34,
  },
  history: {
    paddingHorizontal: 19,
    paddingTop: 16,
  },
  statusCard: {
    backgroundColor: '#ECF4FF',
    borderColor: color.verificationBlue,
    borderRadius: 14,
    borderWidth: 1,
    gap: 14,
    minHeight: 124,
    padding: 21,
  },
  statusCardDanger: {
    backgroundColor: '#FFF0F0',
    borderColor: '#C21717',
  },
  statusTitle: {
    color: color.text,
    fontFamily: 'Satoshi-Black',
    fontSize: 16,
    lineHeight: 20,
  },
  statusText: {
    color: color.textMuted,
    fontFamily: 'Satoshi-Regular',
    fontSize: 13,
    lineHeight: 19,
  },
});
