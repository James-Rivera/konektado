import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { VerificationSummary } from '@/types/verification.types';
import {
  getSavedVerificationStep,
  getVerificationReturnMessage,
  resolveResidentVerification,
} from '@/utils/resident-verification';

function request(status: VerificationSummary['status'], overrides: Partial<VerificationSummary> = {}): VerificationSummary {
  return {
    id: status,
    idType: 'barangay_certificate',
    status,
    reviewerNote: null,
    createdAt: '2026-11-01T00:00:00.000Z',
    reviewedAt: null,
    updatedAt: '2026-11-01T00:00:00.000Z',
    ...overrides,
  };
}

test('new residents and cancelled requests can start verification', () => {
  for (const history of [[], [request('cancelled')], [request('skipped')]]) {
    const verification = resolveResidentVerification(history, {});
    assert.equal(verification.status, 'not_started');
    assert.equal(getSavedVerificationStep({ verification, editingRequestId: null, submittedRequestId: null }), null);
  }
});

test('resolving the saved record after startup opens pending review without the OTP form', () => {
  const history = [request('pending', { uploadComplete: true })];
  for (const savedRows of [history, structuredClone(history)]) {
    const verification = resolveResidentVerification(savedRows, {});
    assert.equal(verification.status, 'pending');
    assert.deepEqual(verification.history, history);
    assert.equal(getSavedVerificationStep({ verification, editingRequestId: null, submittedRequestId: null }), 'submitted');
  }
});

test('a completed local upload stays submitted during the request refresh', () => {
  const verification = resolveResidentVerification([], {});
  assert.equal(getSavedVerificationStep({
    verification,
    editingRequestId: null,
    submittedRequestId: 'new-request',
  }), 'submitted');
});

test('interrupted legacy uploads are restartable without hiding a ready pending request', () => {
  const incomplete = request('pending', { id: 'incomplete', uploadComplete: false });
  const ready = request('pending', { id: 'ready', uploadComplete: true });
  const verification = resolveResidentVerification([incomplete], {});
  assert.equal(verification.status, 'incomplete');
  assert.equal(getSavedVerificationStep({ verification, editingRequestId: null, submittedRequestId: null }), 'failure');
  assert.equal(resolveResidentVerification([incomplete, ready], {}).currentRequest?.id, 'ready');
});

test('existing approvals and legacy verification timestamps open the verified screen', () => {
  for (const verification of [
    resolveResidentVerification([request('approved')], {}),
    resolveResidentVerification([], { barangay_verified_at: '2026-01-01' }),
    resolveResidentVerification([request('pending', { uploadComplete: true })], { verified_at: '2026-01-01' }),
  ]) {
    assert.equal(verification.status, 'verified');
    assert.equal(getSavedVerificationStep({ verification, editingRequestId: null, submittedRequestId: null }), 'success');
  }
});

test('rejection and correction preserve their reason and open the form only after resubmit is chosen', () => {
  for (const status of ['rejected', 'needs_more_info'] as const) {
    const returned = request(status, { reviewerNote: 'Use a clearer photo.' });
    const verification = resolveResidentVerification([returned, request('approved')], {});
    assert.equal(verification.status, status);
    assert.equal(getVerificationReturnMessage(status, verification.currentRequest?.reviewerNote), 'Use a clearer photo.');
    assert.equal(getSavedVerificationStep({ verification, editingRequestId: null, submittedRequestId: null }), 'failure');
    assert.equal(getSavedVerificationStep({ verification, editingRequestId: returned.id, submittedRequestId: null }), null);
  }
});
