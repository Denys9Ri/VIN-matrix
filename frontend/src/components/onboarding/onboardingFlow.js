export const ONBOARDING_TOTAL_STEPS = 6;
export const BUSINESS_TYPES = ['sto', 'store'];

export function normalizeOnboardingStep(value) {
  const step = Number(value);
  return Number.isInteger(step) ? Math.max(1, Math.min(ONBOARDING_TOTAL_STEPS, step)) : 1;
}

export function getOnboardingFlow(data) {
  const checklist = data?.checklist || [];
  const state = data?.state || {};
  const done = (id) => checklist.some((item) => item.id === id && item.done);
  const configuredBusiness = BUSINESS_TYPES.includes(data?.company?.business_type) ? data.company.business_type : null;
  const businessSelected = done('business') && Boolean(configuredBusiness);
  const deferred = Boolean(data?.is_completed && state.setup_deferred);
  const businessReady = businessSelected || (deferred && Boolean(configuredBusiness));
  const companyReady = done('company') && Boolean(data?.is_completed || state.profile_ready);
  const firstActionReady = done('first_action');

  return {
    businessReady,
    companyReady,
    firstActionReady,
    selectedBusiness: businessSelected ? configuredBusiness : null,
    configuredBusiness,
    lastAvailableStep: !businessReady ? 1 : !companyReady ? 2 : ONBOARDING_TOTAL_STEPS,
    completed: {
      business: businessSelected,
      profile: companyReady,
      documents: done('documents') || Boolean(state.documents_skipped),
      start: Boolean(data?.demo_seeded || state.demo_seeded || state.demo_decision_made),
      delivery: done('delivery') || Boolean(state.delivery_skipped),
      firstAction: firstActionReady || Boolean(state.first_action_skipped),
    },
  };
}

// Route elements can reuse a mounted guard across /onboarding → /app.
// A positive result from the previous navigation must not send a just-completed
// account back before the new request has checked server state.
export function getOnboardingRouteAction({ check, token, navigationKey, supportMode, isOnboardingRoute }) {
  if (supportMode || isOnboardingRoute) return 'allow';
  if (!check || check.token !== token) return 'wait';
  if (!check.required) return 'allow';
  return check.navigationKey === navigationKey ? 'redirect' : 'wait';
}

export function resolveOnboardingStep(requested, flow) {
  return Math.min(normalizeOnboardingStep(requested), flow.lastAvailableStep);
}

// The onboarding API derives first_action from the saved visit/inventory record.
// A second write to mark that step is unnecessary and can fail after the first
// write succeeds. A readback resolves an ambiguous response without retrying it.
export async function submitOnboardingFirstAction(create, readOnboarding) {
  try {
    await create();
    return { status: 'saved' };
  } catch (error) {
    if (error?.response?.status >= 400 && error.response.status < 500
        && error.response.status !== 408) {
      return { status: 'rejected', error };
    }
    try {
      const data = await readOnboarding();
      if (getOnboardingFlow(data).firstActionReady) return { status: 'saved', data };
      return { status: 'unknown', data };
    } catch {
      return { status: 'unknown' };
    }
  }
}
