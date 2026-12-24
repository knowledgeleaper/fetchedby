// Some owners want AI to find them, others want it kept out; the same fetches answer both
export type CheckGoal = 'in' | 'out';

export const checkGoal = (value: string | null | undefined): CheckGoal => (value === 'out' ? 'out' : 'in');
