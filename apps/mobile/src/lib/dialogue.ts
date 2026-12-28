/** What a conversation can start from: only what the other person shared about themselves. */
export type DialogueProfile = {
  name: string;
  interests?: readonly string[];
  venue?: string;
  status?: string;
};

/**
 * Up to three opening lines built from the match's own plan and interests. They are proposals:
 * nothing is ever sent until the person presses send.
 */
export function icebreakers(profile: DialogueProfile): string[] {
  const lines: string[] = [];
  if (profile.venue) lines.push(`Tu seras à ${profile.venue} ce soir ?`);
  else if (profile.status) lines.push(`« ${profile.status} » : je peux me joindre à toi ?`);
  // Interests may be cut out of a free-text bio: only short ones read as interests.
  const [first, second] = (profile.interests ?? []).filter((item) => item.split(' ').length <= 3);
  if (first) lines.push(`${first} : tu me racontes ?`);
  if (second) lines.push(`Plutôt ${second} ou nouvelle découverte ce week-end ?`);
  if (!lines.length) lines.push(`Salut ${profile.name} ! Ton plan idéal ce soir ?`);
  return lines.slice(0, 3);
}

const normalize = (value: string) =>
  value
    .toLocaleLowerCase('fr-FR')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

/**
 * Demo mode only: the answer of a fictional profile, on a conversation labelled as simulated.
 * It reads what was written so the exchange holds together. A real member is never imitated.
 */
export function demoReply(profile: DialogueProfile, text: string, turn: number): string {
  const said = normalize(text);
  const has = (...words: string[]) =>
    words.some((word) => new RegExp(`(^|[^a-z])${word}`).test(said));
  const interest = profile.interests?.find((item) => said.includes(normalize(item)));

  if (has('heure', 'quand', 'vers ')) return 'Vers 21 h, ça te va ?';
  if (interest)
    return `Oui, ${interest.toLocaleLowerCase('fr-FR')}, j’adore ! Et toi, depuis quand ?`;
  if (
    profile.venue &&
    (has('ou ', 'lieu', 'bar', 'verre', 'soir') || said.includes(normalize(profile.venue)))
  )
    return `Je pensais à ${profile.venue}. Tu connais ?`;
  if (has('salut', 'hello', 'coucou', 'hey', 'bonsoir'))
    return profile.status
      ? `Salut ! Moi ce soir : ${profile.status.toLocaleLowerCase('fr-FR')}. Et toi ?`
      : 'Salut ! Tu as un plan ce soir ?';
  const follow = [
    'Ça me tente bien. Tu proposes quoi ?',
    'Carrément ! Raconte-m’en plus.',
    'Ok, je note. On se capte là-bas ?',
  ];
  return follow[turn % follow.length]!;
}
