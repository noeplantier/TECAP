import type { ReportReason } from '../services/safety';

export const REPORT_REASONS: ReadonlyArray<{ id: ReportReason; label: string }> = [
  { id: 'harassment', label: 'Harcèlement ou comportement déplacé' },
  { id: 'fake_profile', label: 'Faux profil ou usurpation' },
  { id: 'inappropriate_content', label: 'Contenu inapproprié' },
  { id: 'spam', label: 'Spam ou arnaque' },
  { id: 'underage', label: 'Personne qui semble mineure' },
  { id: 'safety', label: 'Je me sens en danger' },
  { id: 'other', label: 'Autre' },
];
