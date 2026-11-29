import { db } from './client';

// Rennes-specific for now; replaced by a generic zone waitlist with the pilot-zone work.
export type RennesWaitlistStatus = { count: number; threshold: number; cityOpen: boolean };

function parseStatus(value: unknown): RennesWaitlistStatus {
  if (typeof value !== 'object' || value === null) throw new Error('Réponse waitlist invalide.');
  const result = value as Record<string, unknown>;
  return {
    count: Number(result.count ?? 0),
    threshold: Number(result.threshold ?? 500),
    cityOpen: result.cityOpen === true,
  };
}

export async function fetchRennesWaitlistStatus(): Promise<RennesWaitlistStatus> {
  const { data, error } = await db().rpc('get_rennes_waitlist_status');
  if (error) throw error;
  return parseStatus(data);
}

export async function joinRennesWaitlist(input: {
  firstName: string;
  age: number;
  email: string;
}): Promise<RennesWaitlistStatus> {
  const { data, error } = await db().rpc('join_rennes_waitlist', {
    p_first_name: input.firstName,
    p_age: input.age,
    p_email: input.email,
    p_consent: true,
  });
  if (error) throw error;
  return parseStatus(data);
}
