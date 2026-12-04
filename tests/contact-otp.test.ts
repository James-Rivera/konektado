import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createClient } from '@supabase/supabase-js';
import ts from 'typescript';

import * as philSms from '../supabase/functions/_shared/philsms';
import * as adminTest from '../supabase/functions/contact-otp/admin-test';

const localUrl = 'http://kong:8000';
const testCode = String(42).padStart(6, '0');
const phone = `639${String(135).padStart(9, '0')}`;
const secret = 'fixture-only-hmac';
const entry = ts.transpileModule(readFileSync('supabase/functions/contact-otp/index.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

type Challenge = {
  id: string;
  user_id: string;
  phone_e164: string;
  code_hash: string;
  expires_at: string;
  provider_message_id: string | null;
  verified_at: string | null;
  consumed_at: string | null;
  sent_at: string;
  attempts: number;
  max_attempts: number;
};

async function readResponse(response: Response) {
  return await response.json() as Record<string, unknown>;
}

function makeFixture({ url = localUrl, hosted = false, isAdmin = true } = {}) {
  let handler: ((request: Request) => Promise<Response>) | undefined;
  let authorized = isAdmin;
  let reservationConflicts = 0;
  const challenges: Challenge[] = [];
  const environment: Record<string, string> = {
    SUPABASE_URL: url,
    SUPABASE_SERVICE_ROLE_KEY: 'fixture-only-service-key',
    CONTACT_OTP_HMAC_SECRET: secret,
    CONTACT_OTP_ADMIN_TEST_ENABLED: 'true',
    CONTACT_OTP_ADMIN_TEST_CODE: testCode,
  };
  if (hosted) environment.SB_REGION = 'fixture-region';

  const api: typeof fetch = async (input, init) => {
    const req = new URL(String(input));
    assert.equal(req.origin, url);
    if (req.pathname === '/auth/v1/user') return Response.json({ id: 'resident', aud: 'authenticated' });
    if (req.pathname === '/rest/v1/user_roles') {
      assert.equal(req.searchParams.get('user_id'), 'eq.resident');
      assert.equal(req.searchParams.get('role'), 'eq.barangay_admin');
      return Response.json(authorized ? [{ id: 'admin-role' }] : []);
    }
    if (req.pathname === '/rest/v1/rpc/verify_contact_otp_atomic') {
      const proof = JSON.parse(String(init?.body));
      const challenge = challenges.find((row) => row.id === proof.p_challenge_id && row.user_id === proof.p_user_id);
      if (!challenge) return Response.json({ status: 'challenge_not_found' });
      if (challenge.consumed_at) return Response.json({ status: 'challenge_consumed' });
      if (Date.parse(challenge.expires_at) <= Date.now()) return Response.json({ status: 'code_expired' });
      if (challenge.attempts >= challenge.max_attempts) return Response.json({ status: 'attempt_limit_reached' });
      if (challenge.code_hash !== proof.p_candidate_hash) {
        challenge.attempts += 1;
        return Response.json({ status: 'invalid_code' });
      }
      challenge.verified_at = new Date().toISOString();
      return Response.json({ status: 'verified' });
    }
    assert.equal(req.pathname, '/rest/v1/contact_otp_challenges');
    if (init?.method === 'POST') {
      const draft = JSON.parse(String(init.body));
      if (challenges.some((row) => row.user_id === draft.user_id && Date.parse(row.sent_at) > Date.now() - 60_000)) {
        reservationConflicts += 1;
        return Response.json({ code: 'PT429', message: 'A contact OTP send is already reserved.' }, { status: 429 });
      }
      challenges.push({ ...draft, sent_at: new Date().toISOString(),
        attempts: 0, verified_at: null, consumed_at: null });
      return new Response(null, { status: 201 });
    }
    const selected = challenges.filter((row) => [...req.searchParams].every(([key, value]) => {
      if (value.startsWith('eq.')) return String(row[key as keyof Challenge]) === value.slice(3);
      if (value === 'is.null') return row[key as keyof Challenge] === null;
      if (value.startsWith('gt.')) return String(row[key as keyof Challenge]) > value.slice(3);
      if (key === 'or' && row.provider_message_id) {
        return !value.split('not.in.(')[1]?.split(')')[0]?.split(',').includes(row.provider_message_id);
      }
      return true;
    }));
    return Response.json(selected.slice(0, Number(req.searchParams.get('limit') ?? selected.length)));
  };

  const modules: Record<string, unknown> = {
    'npm:@supabase/supabase-js@2.100.1': {
      createClient: (base: string, key: string, options?: Parameters<typeof createClient>[2]) =>
        createClient(base, key, { ...options, global: { ...options?.global, fetch: api } }),
    },
    './admin-test.ts': adminTest,
    '../_shared/philsms.ts': {
      ...philSms,
      sendPhilSms() { throw new Error('The fixture must never send SMS.'); },
    },
  };
  const neverFetch = () => { throw new Error('The fixture must never fetch a live endpoint.'); };
  const load = new Function('require', 'exports', 'Deno', 'console', 'fetch', entry);
  load((name: string) => modules[name], {}, {
    env: { get: (key: string) => environment[key] },
    serve: (callback: typeof handler) => { handler = callback; },
  }, { error() {}, info() {} }, neverFetch);
  assert.ok(handler);
  const call = (body: object) => handler!(new Request('http://localhost/contact-otp', {
    method: 'POST', headers: { authorization: 'Bearer fixture-session' }, body: JSON.stringify(body),
  }));

  return { call, challenges, conflicts: () => reservationConflicts,
    setAdmin: (value: boolean) => { authorized = value; } };
}

test('local OTP test configuration requires explicit opt-in, local gateway and a private code', () => {
  const input = { code: testCode, enabled: true, hosted: false, url: localUrl };
  assert.equal(adminTest.getLocalAdminTestCode(input), testCode);
  for (const change of [{ enabled: false }, { hosted: true }, { code: undefined },
    { url: 'https://fixture.supabase.co' }, { url: 'http://kong:8000@external.invalid' }]) {
    assert.equal(adminTest.getLocalAdminTestCode({ ...input, ...change }), null);
  }
});

test('an authorized local admin can verify and resume their bound challenge without sending SMS', async () => {
  const { call, challenges } = makeFixture();
  const sent = await readResponse(await call({ action: 'send', phone }));
  assert.equal(sent.deliveryStatus, 'simulated');
  assert.equal(Object.hasOwn(sent, 'code'), false);
  assert.equal((await call({ action: 'verify', challengeId: sent.challengeId, code: testCode })).status, 200);
  const resumed = await readResponse(await call({ action: 'send', phone }));
  assert.equal(resumed.deliveryStatus, 'already_verified');
  assert.equal(resumed.challengeId, sent.challengeId);
  assert.equal(challenges.length, 1);
  challenges[0].consumed_at = new Date().toISOString();
  assert.equal((await call({ action: 'send', phone })).status, 429);
});

test('ordinary residents and hosted admins cannot create a test challenge', async () => {
  for (const config of [{ isAdmin: false }, { hosted: true }, { url: 'https://fixture.supabase.co' }]) {
    const { call, challenges } = makeFixture(config);
    const sent = await call({ action: 'send', phone });
    assert.equal(sent.status, 503);
    assert.equal(challenges.length, 0);
  }
});

test('concurrent callers use the reserved challenge after the database rejects a duplicate', async () => {
  const { call, challenges, conflicts } = makeFixture();
  const send = async () => readResponse(await call({ action: 'send', phone }));
  const first = await Promise.all([send(), send()]);
  assert.equal(conflicts(), 1);
  assert.equal(first[0].deliveryStatus, 'simulated');
  assert.equal(first[0].challengeId, first[1].challengeId);
  assert.equal(challenges.length, 1);
});

test('test code fails after role revocation and remains subject to the atomic expiry check', async () => {
  const { call, challenges, setAdmin } = makeFixture();
  const sent = await readResponse(await call({ action: 'send', phone }));
  const verify = () => call({ action: 'verify', challengeId: sent.challengeId, code: testCode });
  setAdmin(false);
  assert.equal((await verify()).status, 400);
  assert.equal(challenges[0].verified_at, null);
  setAdmin(true);
  challenges[0].expires_at = new Date(Date.now() - 1000).toISOString();
  assert.equal((await readResponse(await verify())).error, 'code_expired');
});
