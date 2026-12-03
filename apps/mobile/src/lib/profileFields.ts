export type EditableField = 'first_name' | 'bio';
export type ChoiceFieldName = 'gender' | 'seeking';

export const NAME_MAX = 40;
export const OCCUPATION_MAX = 60;
export const CAPTION_MAX = 200;
export const MAX_INTERESTS = 6;
export const MAX_FAVORITE_PLACES = 5;

/** The server accepts exactly these (migration 0018). */
export const INTEREST_CHOICES = [
  'Musique',
  'Concerts',
  'Cocktails',
  'Cuisine',
  'Sport',
  'Surf',
  'Randonnée',
  'Cinéma',
  'Art',
  'Danse',
  'Jeux',
  'Voyages',
  'Lecture',
  'Photo',
] as const;

/** Favourite kind of evening: the plans of the evening status, without "Autre". */
export const FAVORITE_OUTING_CHOICES = [
  'Verre / bar',
  'Restaurant',
  'Concert',
  'Club',
  'Match',
  'Plage',
  'Chill',
  'Entre amis',
] as const;
export const BIO_MAX = 500;

export const GENDER_CHOICES = [
  { value: 'woman', label: 'Femme' },
  { value: 'man', label: 'Homme' },
  { value: 'non_binary', label: 'Non binaire' },
] as const;

export const SEEKING_CHOICES = [
  { value: 'women', label: 'Femmes' },
  { value: 'men', label: 'Hommes' },
  { value: 'both', label: 'Les deux' },
] as const;

/** Maps older free-text values (French words, plurals) onto the three values the server filters on. */
export function normalizeSeeking(value: string | null | undefined): 'women' | 'men' | 'both' | '' {
  const v = (value ?? '').trim().toLowerCase();
  if (['women', 'woman', 'femme', 'femmes', 'female'].includes(v)) return 'women';
  if (['men', 'man', 'homme', 'hommes', 'male'].includes(v)) return 'men';
  if (['both', 'les deux', 'hommes et femmes', 'tous', 'all'].includes(v)) return 'both';
  return '';
}

export function normalizeGender(
  value: string | null | undefined,
): 'woman' | 'man' | 'non_binary' | '' {
  const v = (value ?? '').trim().toLowerCase();
  if (['woman', 'women', 'female', 'femme', 'femmes'].includes(v)) return 'woman';
  if (['man', 'men', 'male', 'homme', 'hommes'].includes(v)) return 'man';
  if (['non_binary', 'non-binaire', 'non binaire', 'nonbinary'].includes(v)) return 'non_binary';
  return '';
}

export function choiceLabel(
  choices: ReadonlyArray<{ value: string; label: string }>,
  value: string,
): string {
  return choices.find((choice) => choice.value === value)?.label ?? 'À renseigner';
}

/** Returns an honest French message, or null when the value can be saved. */
export function validateField(field: EditableField, raw: string): string | null {
  const value = raw.trim();
  if (field === 'first_name') {
    if (!value) return 'Le prénom ne peut pas être vide.';
    if (value.length > NAME_MAX) return `Le prénom fait ${NAME_MAX} caractères au maximum.`;
  }
  if (field === 'bio' && value.length > BIO_MAX)
    return `La présentation fait ${BIO_MAX} caractères au maximum.`;
  return null;
}
