# TÉCAP PRO v1 : fiche, événements, offres, intérêt

Ce document dit ce qui est livré, ce qui a été vérifié et ce qui ne l'a pas été. Il couvre les
priorités 1 et 2 du cahier PRO v1. Rien n'a été déployé, et la base Supabase du projet n'a reçu
aucune migration : tout est écrit et testé en local.

## Ce que fait chaque partie

| Priorité                                | Livré                                                                                                                                                                                                                   |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Comptes pro                             | Rôle `partner` du profil + `venue_members` ; propriétaire ou équipe (`owner` / `staff`). Rattachement par TÉCAP.                                                                                                        |
| Fiche établissement                     | Nom, logo, photos (6), description, adresse, **repère sur la carte** (position de l'appareil), téléphone, site (http/https), horaires, catégorie, infos pratiques. Aperçu « comme les utilisateurs ».                   |
| Événements                              | Titre, description, infos pratiques, date, horaires, publication ou brouillon. Le lieu est celui de la fiche.                                                                                                           |
| Offres simples                          | Happy hour, étudiants, entrée gratuite, offre événement (rattachée à un événement du même lieu), autre. Date de fin, publication.                                                                                       |
| « Ça m'intéresse » / « J'y vais »       | Un état par utilisateur et par événement, écrit seulement par `set_event_interest`. Le pro voit des **totaux** par événement, jamais une identité.                                                                      |
| Carte et calendrier                     | Les lieux publiés qui ont placé leur repère sont des marqueurs de la carte existante. Agenda avec calendrier mensuel, filtres date (aujourd'hui, week-end, 7 jours) et catégorie.                                       |
| QR, préinscription, source (priorité 2) | Déjà livrés (PR #19 et #20) : un code par support, scans comptés sans identité, préinscription 18+, double confirmation (e-mail simulé), chiffres et classement. Le lot PRO v1 n'y change rien, sauf l'aide à la fiche. |

## Données (migration `0022_pro_v1_catalog.sql`)

Additive, jamais appliquée à distance. Réutilise l'existant plutôt que de créer des doublons :
pas de table `partner_accounts` (`venue_members.role`), pas de `venue_photos` (`photo_paths`),
`preinscriptions` tient lieu de `preregistrations`.

- `venues` : `category`, `latitude`/`longitude` (les deux ou aucune), `logo_path`, `phone`,
  `website`, `practical_info`, `entitlements` (jsonb).
- `events.info`, `offers.kind`, `offers.event_id` (même lieu, vérifié par déclencheur).
- `event_interest` + `set_event_interest` + `get_event_interest_summary`.
- `admin_set_member_role`, `is_venue_owner`.

**Hors périmètre, préparé seulement** : abonnements, paiements, facturation, statistiques
avancées, sponsoring, campagnes, notifications, codes promo, billetterie, TÉCAP Night. Le plan et
`entitlements` existent comme colonnes que rien ne lit ; aucun prix n'est dans le code.

## Règles qui protègent les gens

- Un pro ne voit jamais qui s'intéresse à un événement ni où se trouve un utilisateur : seulement
  des totaux. Ce sont des indicateurs d'intérêt, pas une preuve de présence.
- Seul un propriétaire modifie la fiche. L'équipe gère événements et offres. Un partenaire ne
  peut pas modifier `plan`, `entitlements`, la publication ni la mise en avant.
- Les lectures restent réservées aux utilisateurs connectés (comme avant). Les lieux, événements
  et offres non publiés ne sont lisibles que par leur lieu et par TÉCAP.
- Mode démo : aucune donnée inventée. L'agenda affiche « Mode démo » et ne liste rien.
- Un enregistrement qui échoue ne dit jamais « enregistré » ; un choix d'intérêt refusé par le
  serveur revient à son état précédent avec un message.

## Vérifié

- Suite SQL locale (base PostgreSQL jetable) : 259 contrôles, 0 échec. Elle couvre les droits, les
  contraintes, l'état unique par événement, les totaux sans identité et les refus.
- `pnpm typecheck`, `pnpm lint`, `pnpm format:check` et `pnpm test` (78 suites, 596 tests) passent.
- `expo export --platform web` : une seule exécution, au dernier lot (résultat dans la PR).

## Non vérifié

- Aucune migration n'a tourné sur un vrai serveur Supabase (le projet est en pause).
- Les écrans n'ont pas été ouverts dans un navigateur ni un simulateur : seuls les tests les
  ont exercés. Le choix de photo, la localisation et l'envoi d'image sont simulés en test.
- Pas de test de charge, pas de limitation de débit sur `set_event_interest`.

## Défauts connus

- Pas d'écran admin pour attribuer propriétaire ou équipe (SQL, voir `supabase/verify.md`).
- Le repère est la position de l'appareil à cet instant : pas de recherche d'adresse ni de carte
  pour le déplacer.
- La carte d'aperçu de l'onglet Sorties n'affiche pas les lieux partenaires (la grande carte, si).
- Un utilisateur ne peut pas lister ses propres « J'y vais ».
- Le filtre de date n'existe que dans l'agenda, pas sur la carte.
- Les membres de l'équipe peuvent encore déposer des fichiers dans le dossier du lieu du bucket
  public, sans pouvoir les rattacher à la fiche.
- Le plan garde l'énumération existante (`launch`, `premium`, `evenings`) : c'est une étiquette,
  non contractuelle, et rien n'est conditionné par elle.

## Ordre d'application, le jour où Supabase est réactivé

Voir `supabase/verify.md` : migrations 0012 à 0022 dans l'ordre, 0019 seule, puis les vérifications
et la procédure d'équipe. Ne rien appliquer sans cette lecture.
