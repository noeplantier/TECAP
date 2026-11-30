import { db, requireUserId } from './client';

export type Entitlements = { premium: boolean; invitationCredits: number; activeBoosts: number };

/** Reads what the server says the person owns. The client never grants entitlements itself. */
export async function fetchEntitlements(): Promise<Entitlements> {
  const userId = await requireUserId();
  const nowIso = new Date().toISOString();
  const [{ data: purchases, error: purchasesError }, { data: boosts, error: boostsError }] =
    await Promise.all([
      db()
        .from('purchases')
        .select('product_id,remaining_uses,status,expires_at')
        .eq('user_id', userId)
        .eq('status', 'active'),
      db()
        .from('boosts')
        .select('id')
        .eq('user_id', userId)
        .eq('status', 'active')
        .gt('ends_at', nowIso),
    ]);
  if (purchasesError) throw purchasesError;
  if (boostsError) throw boostsError;
  const premium = (purchases ?? []).some(
    (purchase) =>
      purchase.product_id.includes('premium') &&
      (!purchase.expires_at || purchase.expires_at > nowIso),
  );
  const invitationCredits = (purchases ?? [])
    .filter((purchase) => purchase.product_id.includes('invite'))
    .reduce((total, purchase) => total + (purchase.remaining_uses ?? 0), 0);
  return { premium, invitationCredits, activeBoosts: boosts?.length ?? 0 };
}
