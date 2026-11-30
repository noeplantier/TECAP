import type { OfferId } from '../state/useAppStore';

export type PurchaseResult = { ok: true; offerId: OfferId; mode: 'backend' };

/**
 * Extension point for a future payment engine (App Store / Google Play / RevenueCat).
 * There is intentionally NO implementation: the shop does not sell or grant anything today, and
 * entitlements are only ever read from the server.
 */
export type CommerceAdapter = { purchase: (offerId: OfferId) => Promise<PurchaseResult> };
