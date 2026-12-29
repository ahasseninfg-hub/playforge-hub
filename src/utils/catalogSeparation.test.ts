import { describe, expect, it } from 'vitest';
import type { ManagedGame } from '../types';
import { isDeveloperSubmittedManagedGame } from './catalogSeparation';

const record = (payload: ManagedGame['payload']): Pick<ManagedGame, 'payload'> => ({ payload });

describe('admin-curated catalog separation', () => {
  it('identifies developer submissions by their managed payload marker', () => {
    expect(isDeveloperSubmittedManagedGame(record({ developerSubmissionId: 'submission-1' }))).toBe(true);
    expect(isDeveloperSubmittedManagedGame(record({ mobileGame: { id: 'submission-submission-1' } }))).toBe(true);
    expect(isDeveloperSubmittedManagedGame(record({}))).toBe(false);
    expect(isDeveloperSubmittedManagedGame(record({ developer: 'Staff' }))).toBe(false);
  });
});