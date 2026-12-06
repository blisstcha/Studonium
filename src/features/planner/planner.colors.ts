export const DEFAULT_PLAN_COLOR = '#A78BCC';

export function validPlanColor(value: unknown): value is string {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
}

export function getPlanColor(plan: { color?: string }): string {
  return validPlanColor(plan.color) ? plan.color : DEFAULT_PLAN_COLOR;
}
