import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getOnboardingRouteAction, getOnboardingFlow, normalizeOnboardingStep, ONBOARDING_TOTAL_STEPS, resolveOnboardingStep, submitOnboardingFirstAction } from '../src/components/onboarding/onboardingFlow.js';

function payload({ business = false, profile = false, completed = false, type = 'sto', record = false, skipped = false } = {}) {
  return {
    company: { business_type: type, name: 'ТОВ Тест', phone: '+380000000001' },
    state: { business_type_selected: business, profile_ready: profile, documents_skipped: skipped, delivery_skipped: skipped, first_action_skipped: skipped },
    is_completed: completed,
    checklist: [
      { id: 'business', done: business },
      { id: 'company', done: true },
      { id: 'first_action', done: record },
    ],
  };
}

test('a server-default STO does not count as an explicit selection', () => {
  const flow = getOnboardingFlow(payload());
  assert.equal(flow.selectedBusiness, null);
  assert.equal(flow.lastAvailableStep, 1);
  assert.equal(resolveOnboardingStep('6', flow), 1);
});

test('required steps cap deep links until the user confirms prefilled company details', () => {
  const pending = getOnboardingFlow(payload({ business: true, type: 'store' }));
  assert.equal(pending.selectedBusiness, 'store');
  assert.equal(pending.companyReady, false);
  assert.equal(resolveOnboardingStep('6', pending), 2);

  const ready = getOnboardingFlow(payload({ business: true, profile: true, type: 'store' }));
  assert.equal(ready.companyReady, true);
  assert.equal(resolveOnboardingStep('6', ready), ONBOARDING_TOTAL_STEPS);
  assert.equal(ONBOARDING_TOTAL_STEPS, 6);
});

test('legacy completed companies can return to optional steps and skipping does not create a record', () => {
  const flow = getOnboardingFlow(payload({ business: true, completed: true, skipped: true }));
  assert.equal(resolveOnboardingStep('bad-step', flow), 1);
  assert.equal(normalizeOnboardingStep('99'), 6);
  assert.equal(resolveOnboardingStep('6', flow), 6);
  assert.equal(flow.completed.documents, true);
  assert.equal(flow.completed.delivery, true);
  assert.equal(flow.completed.firstAction, true);
  assert.equal(flow.firstActionReady, false);
});

test('saved first action needs no follow-up state write', async () => {
  let writes = 0;
  const result = await submitOnboardingFirstAction(async () => { writes += 1; }, async () => assert.fail('Successful creation does not need a second request'));
  assert.deepEqual(result, { status: 'saved' });
  assert.equal(writes, 1);
});

test('a lost response triggers readback, not another create, and recognizes a saved visit', async () => {
  let writes = 0;
  const next = payload({ business: true, profile: true, record: true });
  const result = await submitOnboardingFirstAction(async () => { writes += 1; throw new Error('connection lost'); }, async () => next);
  assert.deepEqual(result, { status: 'saved', data: next });
  assert.equal(writes, 1);
});

test('if creation is uncertain keep it blocked, but surface a clear validation rejection for correction', async () => {
  assert.deepEqual(await submitOnboardingFirstAction(async () => { throw new Error('offline'); }, async () => { throw new Error('offline'); }), { status: 'unknown' });
  const err = { response: { status: 400 } };
  assert.deepEqual(await submitOnboardingFirstAction(async () => { throw err; }, async () => assert.fail('Do not read back after explicit rejection')), { status: 'rejected', error: err });
});

test('the wizard wires selection, navigation guards, and creation to the guarded flow', () => {
  const s = readFileSync(new URL('../src/pages/Onboarding.jsx', import.meta.url), 'utf8');
  assert.match(s, /disabled=\{!selected \|\| busy\}[^>]*>\{busy \? 'Зберігаємо\.\.\.' : 'Далі'\}/);
  assert.match(s, /index \+ 1 > flow\.lastAvailableStep/);
  assert.match(s, /if \(actionLock\.current\) return null/);
  assert.match(s, /ensureRequiredSteps\(\) \|\| flow\.firstActionReady/);
  assert.doesNotMatch(s, /action: 'first_action_done'/);
});


test('an onboarding result from the previous location cannot bounce a just-completed user', () => {
  const token = 'test-session';
  const oldCheck = { token, navigationKey: 'onboarding', required: true };
  const workspace = { token, navigationKey: 'workspace', isOnboardingRoute: false, supportMode: false };
  assert.equal(getOnboardingRouteAction({ ...workspace, check: oldCheck }), 'wait');
  assert.equal(getOnboardingRouteAction({ ...workspace, check: { token, navigationKey: 'workspace', required: false } }), 'allow');
  assert.equal(getOnboardingRouteAction({ ...workspace, check: { token, navigationKey: 'workspace', required: true } }), 'redirect');
  assert.equal(getOnboardingRouteAction({ ...workspace, check: { ...oldCheck, token: 'old-session' } }), 'wait');
  assert.equal(getOnboardingRouteAction({ ...workspace, check: oldCheck, supportMode: true }), 'allow');
});

test('a user who deferred can open optional setup without falsely marking the default mode chosen', () => {
  const data = payload({ completed: true, type: 'store' });
  data.state.setup_deferred = true;
  const flow = getOnboardingFlow(data);
  assert.equal(flow.configuredBusiness, 'store');
  assert.equal(flow.selectedBusiness, null);
  assert.equal(flow.completed.business, false);
  assert.equal(resolveOnboardingStep('3', flow), 3);
  assert.equal(resolveOnboardingStep('6', flow), 6);
});
