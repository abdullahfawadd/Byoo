export const steps = ['welcome','retail','together','savings','how','protection','hub','preferences','sector','location','email','otp','profile','ready'] as const;
export type Step = typeof steps[number];

export function restoreStep(value: unknown): Step {
  if (value === 'phone') return 'email';
  return steps.find(step => step === value) ?? 'welcome';
}
