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
  const businessReady = done('business') && BUSINESS_TYPES.includes(data?.company?.business_type);
  const companyReady = done('company') && Boolean(data?.is_completed || state.profile_ready);
  const firstActionReady = done('first_action');

  return {
    businessReady,
    companyReady,
    firstActionReady,
    selectedBusiness: businessReady ? data.company.business_type : null,
    lastAvailableStep: !businessReady ? 1 : !companyReady ? 2 : ONBOARDING_TOTAL_STEPS,
    completed: {
      business: businessReady,
      profile: companyReady,
      documents: done('documents') || Boolean(state.documents_skipped),
      start: Boolean(data?.demo_seeded || state.demo_seeded || state.demo_decision_made),
      delivery: done('delivery') || Boolean(state.delivery_skipped),
      firstAction: firstActionReady || Boolean(state.first_action_skipped),
    },
  };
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
