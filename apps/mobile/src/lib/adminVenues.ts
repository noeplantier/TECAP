import type { AdminVenueInput, PartnershipStatus } from '../services';
import { isValidEmail, isValidPhone } from './preregistration';

/** A partnership is a status, not a contract: nothing in the app depends on it. */
export const STATUSES: readonly { key: PartnershipStatus; label: string }[] = [
  { key: 'prospect', label: 'Prospect' },
  { key: 'active', label: 'Partenaire actif' },
  { key: 'paused', label: 'En pause' },
];

export function statusLabel(status: PartnershipStatus): string {
  return STATUSES.find((item) => item.key === status)?.label ?? status;
}

export function emptyVenueInput(citySlug: string): AdminVenueInput {
  return {
    name: '',
    citySlug,
    plan: null,
    isPublished: false,
    status: 'prospect',
    contactName: '',
    contactEmail: '',
    contactPhone: '',
  };
}

export type VenueErrors = Partial<
  Record<'name' | 'citySlug' | 'contactEmail' | 'contactPhone', string>
>;

/** Same limits as the database (name 2 to 80 characters); contact details stay optional. */
export function validateVenueInput(input: AdminVenueInput): VenueErrors {
  const errors: VenueErrors = {};
  const name = input.name.trim();
  if (name.length < 2) errors.name = 'Le nom doit faire au moins 2 caractères.';
  else if (name.length > 80) errors.name = 'Le nom ne peut pas dépasser 80 caractères.';
  if (!input.citySlug) errors.citySlug = 'Choisis une ville.';
  if (input.contactEmail.trim() && !isValidEmail(input.contactEmail)) {
    errors.contactEmail = 'Cette adresse e-mail ne semble pas valide.';
  }
  if (input.contactPhone.trim() && !isValidPhone(input.contactPhone)) {
    errors.contactPhone = 'Ce numéro ne semble pas valide.';
  }
  return errors;
}
