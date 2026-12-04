import type { ResidentVerificationState, VerificationSummary } from '@/types/verification.types';

export function resolveResidentVerification(
  history: VerificationSummary[],
  profile: { barangay_verified_at?: string | null; verified_at?: string | null },
): ResidentVerificationState {
  const latest = history.find((request) => request.status !== 'cancelled' && request.status !== 'skipped');
  if (profile.barangay_verified_at || profile.verified_at || latest?.status === 'approved') {
    return {
      status: 'verified',
      currentRequest: history.find((request) => request.status === 'approved') ?? null,
      history,
    };
  }

  const pending = history.find((request) => request.status === 'pending' && request.uploadComplete);
  if (pending) return { status: 'pending', currentRequest: pending, history };

  const incomplete = history.find((request) => request.status === 'pending');
  if (incomplete) return { status: 'incomplete', currentRequest: incomplete, history };

  const decision = history.find((request) => request.status === 'rejected' || request.status === 'needs_more_info');
  if (decision) {
    return {
      status: decision.status === 'needs_more_info' ? 'needs_more_info' : 'rejected',
      currentRequest: decision,
      history,
    };
  }

  return { status: 'not_started', currentRequest: null, history };
}

export function getVerificationReturnMessage(status: 'rejected' | 'needs_more_info', reason?: string | null) {
  return reason?.trim() || (status === 'needs_more_info'
    ? 'Barangay staff need updated details before approval.'
    : 'Review your details and submit a corrected verification request.');
}

export function getSavedVerificationStep({
  verification,
  editingRequestId,
  submittedRequestId,
}: {
  verification: ResidentVerificationState | null;
  editingRequestId: string | null;
  submittedRequestId: string | null;
}): 'success' | 'submitted' | 'failure' | null {
  if (verification?.status === 'verified') return 'success';
  if (verification?.status === 'pending') return 'submitted';
  if (submittedRequestId && !verification?.history.some((request) => request.id === submittedRequestId)) {
    return 'submitted';
  }
  if (verification?.status === 'incomplete') return 'failure';
  if (
    (verification?.status === 'rejected' || verification?.status === 'needs_more_info') &&
    verification.currentRequest?.id !== editingRequestId
  ) return 'failure';
  return null;
}
