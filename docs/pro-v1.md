# TÉCAP PRO v1 : fiche, événements, offres, intérêt

Ce document dit ce qui est livré, ce qui a été vérifié et ce qui ne l'a pas été. Il couvre les
priorités 1 et 2 du cahier PRO v1. Rien n'a été déployé, et la base Supabase du projet n'a reçu
aucune migration : tout est écrit et testé en local.

## Ce que fait chaque partie

| Priorité                                | Livré                                                                                                                                                                                                                                                                                |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Comptes pro                             | Rôle `partner` du profil + `venue_members` ; propriétaire ou équipe (`owner` / `staff`). Rattachement par TÉCAP, depuis l'écran admin « Lieux partenaires ».                                                                                                                         |
| Fiche établissement                     | Nom, logo, photos (6), description, adresse, **repère sur la carte** (position de l'appareil, puis ajustement par pas de 10 m ou coordonnées collées), téléphone, site (http/https), horaires, catégorie, infos pratiques. Aperçu « comme les utilisateurs ».                        |
| Événements                              | Titre, description, infos pratiques, date, horaires, publication ou brouillon. Le lieu est celui de la fiche.                                                                                                                                                                        |
| Offres simples                          | Happy hour, étudiants, entrée gratuite, offre événement (rattachée à un événement du même lieu), autre. Date de fin, publication.                                                                                                                                                    |
| « Ça m'intéresse » / « J'y vais »       | Un état par utilisateur et par événement, écrit seulement par `set_event_interest`. Le pro voit des **totaux** par événement, jamais une identité.                                                                                                                                   |
| Carte et calendrier                     | Les lieux publiés qui ont placé leur repère sont des marqueurs de la carte existante. Agenda en liste par jour ou en calendrier, filtres date, catégorie et « Mes choix ». Carte filtrable « Ce soir » et « Ce week-end ». L'onglet Sorties annonce les soirées partenaires du soir. |
| QR, préinscription, source (priorité 2) | Déjà livrés (PR #19 et #20) : un code par support, scans comptés sans identité, préinscription 18+, double confirmation (e-mail simulé), chiffres et classement. Le lot PRO v1 n'y change rien, sauf l'aide à la fiche.                                                              |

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

## Finitions (migration `0023_pro_v1_hardening.sql`)

Additive, jamais appliquée à distance. Seul un propriétaire (ou TÉCAP) dépose des fichiers dans le
dossier d'un lieu ; au plus 30 changements d'intérêt par minute et par utilisateur ; TÉCAP gère les
accès d'un lieu (ajout d'un compte existant par e-mail, rôle, retrait), et un lieu qui a une équipe
garde toujours un propriétaire.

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

- Suite SQL locale (base PostgreSQL jetable) : 270 contrôles, 0 échec.
- `pnpm typecheck`, `pnpm lint`, `pnpm format:check` et `pnpm test` passent.
- Écrans relus dans un navigateur, largeur mobile, contre un faux serveur local avec des lieux de
  test : Sorties, agenda, carte et sa fiche, page d'un lieu, espace pro, admin des lieux.
- `expo export --platform web` : une seule exécution, au lot 5, avant les finitions.

## Non vérifié

- Aucune migration n'a tourné sur un vrai serveur Supabase (le projet est en pause).
- Aucun simulateur iOS ou Android. La localisation, le choix de photo et l'envoi d'image sont
  simulés en test.
- Pas de test de charge.

## Défauts connus

- Pas de recherche d'adresse : le repère se règle depuis l'appareil, par pas de 10 m ou avec des
  coordonnées copiées d'une application de cartes.
- Un compte doit exister avant d'être rattaché à un lieu (pas d'invitation par e-mail : aucun
  service d'envoi n'est branché).
- Le plan garde l'énumération existante (`launch`, `premium`, `evenings`) : c'est une étiquette,
  non contractuelle, et rien n'est conditionné par elle.

## Ordre d'application, le jour où Supabase est réactivé

Voir `supabase/verify.md` : migrations 0012 à 0023 dans l'ordre, 0019 seule, puis les vérifications
et la procédure d'équipe. Ne rien appliquer sans cette lecture.
