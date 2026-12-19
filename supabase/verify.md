# Vérification après réactivation de Supabase

> **État au moment de l'écriture** : le projet Supabase `bzijrulrqhnwycgmhcti` est volontairement
> **en pause**. Aucune migration n'a été appliquée à distance, aucun seed n'a été lancé, aucune
> fonction edge n'a été déployée. Les migrations `0012` à `0023` sont écrites et testées **localement
> seulement** (base PostgreSQL jetable, voir « Tests locaux »). Ce document liste ce qu'il faut
> faire, dans l'ordre, le jour où tu réactives le projet.

## 1. Ordre d'application

À appliquer **dans cet ordre exact**, une migration à la fois, sur un projet réactivé (de
préférence d'abord sur une branche Supabase ou un projet de test) :

| #   | Fichier                                          | Rôle                                                                       | Déjà appliqué à distance ? |
| --- | ------------------------------------------------ | -------------------------------------------------------------------------- | -------------------------- |
| 1   | `0001_init.sql`                                  | schéma de base, RLS                                                        | à vérifier                 |
| 2   | `0002_social_mvp.sql`                            | conversations, invitations, achats, blocages, signalements                 | à vérifier                 |
| 3   | `0003_backend_actions.sql`                       | première version de `record_swipe`                                         | à vérifier                 |
| 4   | `0004_realtime_geo_discovery.sql`                | zones, position privée, découverte                                         | à vérifier                 |
| 5   | `0005_catch_notifications.sql`                   | notifications d'invitation                                                 | à vérifier                 |
| 6   | `0006_points_of_interest.sql`                    | lieux                                                                      | à vérifier                 |
| 7   | `0007_map_realtime_performance.sql`              | carte, index                                                               | à vérifier                 |
| 8   | `0008_rennes_waitlist.sql`                       | liste d'attente Rennes                                                     | à vérifier                 |
| 9   | `0009_secure_profiles_geo_chat.sql`              | profils privés, chat idempotent, bucket privé                              | à vérifier                 |
| 10  | `0010_discovery_rpc_acl.sql`                     | droits de la découverte                                                    | à vérifier                 |
| 11  | `0011_profile_photos_storage.sql`                | bucket photos **public** (remplacé par 0012)                               | à vérifier                 |
| 12  | **`0012_safety_invitations_private_photos.sql`** | **nouveau, jamais appliqué**                                               | non                        |
| 13  | **`0013_discovery_filters_quota.sql`**           | **nouveau, jamais appliqué** (à appliquer après 0012)                      | non                        |
| 14  | **`0014_conversation_summaries_pages.sql`**      | **nouveau, jamais appliqué** (à appliquer après 0013)                      | non                        |
| 15  | **`0015_blocked_profiles_list.sql`**             | **nouveau, jamais appliqué** (après 0014)                                  | non                        |
| 16  | **`0016_tecap_pro_partners.sql`**                | **nouveau, jamais appliqué** (après 0015, branche `feat/tecap-pro`)        | non                        |
| 17  | **`0017_notifications_delete.sql`**              | **nouveau, jamais appliqué** (après 0016, branche `feat/tecap-pro`)        | non                        |
| 18  | **`0018_rich_profiles.sql`**                     | **nouveau, jamais appliqué** (après 0017, branche `feat/tecap-pro`)        | non                        |
| 19  | **`0019_lead_status_email_validated.sql`**       | **nouveau, jamais appliqué** (après 0018, **seule** : valeur d’enum)       | non                        |
| 20  | **`0020_partner_qr_preregistration.sql`**        | **nouveau, jamais appliqué** (après 0019, branche `feat/tecap-pro-qr-pwa`) | non                        |
| 21  | **`0021_qr_admin_tools.sql`**                    | **nouveau, jamais appliqué** (après 0020, branche `feat/tecap-pro-qr-pwa`) | non                        |
| 22  | **`0022_pro_v1_catalog.sql`**                    | **nouveau, jamais appliqué** (après 0021, branche `feat/tecap-pro-v1`)     | non                        |
| 23  | **`0023_pro_v1_hardening.sql`**                  | **nouveau, jamais appliqué** (après 0022, branche `feat/tecap-pro-v1`)     | non                        |

Avant de commencer : `select version from supabase_migrations.schema_migrations order by 1;`
(si les migrations passent par la CLI) pour savoir où en est le projet, puis ne rejouer que ce
qui manque. Fais une sauvegarde (Dashboard → Database → Backups) avant `0012`. Applique `0012`, puis `0013`, puis `0014`, jamais dans un autre ordre.

### Ce que fait 0012 (résumé)

- **Corrige un bug de `0009`** : `record_swipe` plantait à chaque swipe valide
  (`column reference "target_id" is ambiguous`). Sans `0012`, aucun like ni dislike ne fonctionne.
- Blocage et signalement par RPC (`block_profile`, `unblock_profile`, `report_profile`), blocage
  appliqué dans les messages, matchs, statuts, non-lus et photos, dans les deux sens.
- Invitations « On se capte ce soir ? » par RPC (`send_catch_request`, `respond_to_catch_request`,
  `list_catch_requests`, `expire_catch_requests`) : une seule invitation en attente par match,
  envoi idempotent, réponse réservée au destinataire, expiration.
- Statuts du soir : 12 h maximum, visibles seulement des personnes de la même ville, non bloquées,
  dont le profil n'est pas masqué.
- Photos : les deux buckets sont privés ; un profil ne peut pointer que vers un fichier de son
  propre dossier ; les personnes matchées gardent l'accès aux photos l'une de l'autre.
- Liste d'attente générique par zone (`get_zone_waitlist_status`, `join_zone_waitlist`) ; les RPC
  Rennes restent en place.
- `delete_own_account`, table de quota en lecture seule, plus aucun accès anonyme aux RPC privées.
- Seule modification de données : les anciennes invitations `pending` en double sont marquées
  `expired` (nécessaire à l'index « une invitation en attente par match »).

### Ce que fait 0013 (résumé)

- `get_discover_candidates` accepte des filtres optionnels d'âge et de distance approximative
  (`p_min_age`, `p_max_age`, `p_max_distance_km`) et renvoie une **tranche de distance**
  (« moins de 5 km », « moins de 10 km »…), jamais de coordonnées. L'ancienne signature à trois
  arguments est supprimée (deux versions avec valeurs par défaut seraient ambiguës pour
  PostgREST) ; les appels par nom d'argument continuent de fonctionner.
- Corrige les positions enregistrées sans date d'expiration, ignorées depuis `0010`.
- `get_like_quota()` indique combien des 25 likes gratuits restent sur la fenêtre glissante de
  24 h et quand une place se libère. La limite reste appliquée par `record_swipe`.
- Les positions privées sont **arrondies à environ 1 km à l'écriture**, quel que soit l'auteur
  de l'écriture, et les lignes existantes sont arrondies aussi.

### Ce que fait 0014 (résumé)

- `get_conversation_summaries()` : la liste des conversations en une seule requête (profil du
  partenaire, aperçu du dernier message, nombre de messages non lus), de la plus récente à la plus
  ancienne, sans les conversations bloquées. Remplace le téléchargement de tous les messages de
  tous les matchs.
- `get_conversation_messages()` : une page de messages (30 par défaut), du plus récent au plus
  ancien, avec un curseur `(created_at, id)` stable : deux messages au même instant ne sont ni
  sautés ni répétés. Elle s'exécute avec les droits de l'appelant, donc la RLS (appartenance au
  match, blocages) décide de ce qui est renvoyé.

### Ce que fait 0016 (TÉCAP PRO)

- **Correctif de sécurité** : le rôle `partner` n'est plus considéré comme « staff »
  (`is_staff_or_admin()`). Avant, un compte `partner` pouvait écrire tous les événements et tous les
  points d'intérêt. Le scan de pass (`scan_pass`) garde sa propre vérification de rôle.
- `venues` (fiche établissement, formule en simple libellé `launch | premium | evenings`),
  `venue_members` (qui gère quel lieu), `offers` (offres exclusives), `events.venue_id` et
  `events.description`.
- Un partenaire modifie **uniquement** les champs descriptifs de **son** lieu, ses événements et ses
  offres. Formule, publication, mise en avant (« Sponsorisé ») et ville sont réservées à un admin.
- Un lieu n'est visible des utilisateurs qu'une fois **publié par un admin** (modération).
- `get_partner_feed(ville)` : événements à venir et offres actives des lieux publiés. Aucune donnée
  d'utilisateur. Bucket `venue-photos` (public, 5 Mo, JPG/PNG/WebP), écriture réservée aux membres.
- Aucune formule n'active ni ne bloque de fonction : décision à prendre avant toute restriction.

**Créer un partenaire (admin, une fois la migration appliquée)** — dans le SQL Editor (rôle service) :

```sql
-- 1. la personne s'inscrit normalement dans l'application (profil créé, rôle 'user')
-- 2. rattacher un nouveau lieu à cette personne (elle devient 'partner')
select public.admin_create_venue('Nom du lieu', 'saint-brieuc', '<uuid du profil>', 'launch');
-- 3. après vérification de la fiche : publier (et, si voulu, mettre en avant)
update public.venues set is_published = true where name = 'Nom du lieu';
-- retirer l'accès : le rôle revient à 'user' quand il ne reste aucun lieu
select public.admin_remove_venue_member('<uuid du lieu>', '<uuid du profil>');
```

### Ce que fait 0017

- Une règle `delete` sur `notifications` : chacun peut supprimer **ses** notifications (une ou
  toutes), jamais celles d'un autre. La création reste réservée au serveur.
- Un index `(user_id, created_at desc)` pour la liste paginée.

### Ce que fait 0018

- `profile_photos.caption` : une légende (200 caractères) par photo ; 6 photos au maximum, imposé
  par la base.
- `profiles` : `occupation`, `favorite_outing`, `interests` (6 au plus, liste fermée),
  `favorite_places` (5 au plus). Tout est facultatif.
- `get_public_profile_details(profil)` : ces champs, avec la même règle de visibilité que les photos.
- `get_my_visited_places()` : les passages de la personne, tirés des **scans acceptés** uniquement.

**Attention** : l'application lit ces colonnes dès le chargement du profil. Elle ne doit être
publiée **qu'après** application de la 0018, sinon l'écran Profil échoue.

**Constat hors périmètre** : la règle `passes_self_insert` (0001) laisse un utilisateur créer sa
propre ligne `passes` (offre et état compris). Les passages n'en dépendent pas, mais la billetterie
TÉCAP Night mérite d'être durcie avant tout usage réel.

### Ce que font 0019 et 0020 (QR terrain et préinscription)

**0019 doit être validée seule avant 0020** : PostgreSQL refuse d’utiliser une valeur d’enum dans
la transaction qui l’ajoute.

- `venues.slug` (généré depuis le nom, unique, **figé** ensuite) ; les lieux existants en reçoivent un.
- `venue_private` : statut `prospect | active | paused` et contact. Lisible par l’admin et les membres
  du lieu seulement (`venues` est lisible par les utilisateurs une fois publié).
- `qr_links` : un code court de 12 caractères par lieu et par support. Jamais supprimé : un code
  révoqué ne fonctionne plus, ses chiffres restent.
- `qr_scans` : heure, empreinte salée du jour, famille d’appareil. **Aucune adresse IP, aucun nom.**
  Les sels de plus d’un jour sont supprimés.
- `preinscriptions` est étendue (lieu et code d’origine, téléphone normalisé, quatre consentements
  datés, confirmation de l’e-mail). Plus aucun accès direct pour les clients.
- Fonctions anonymes : `record_qr_scan`, `register_preregistration`, `confirm_preregistration`.
- `issue_confirmation_token` : **rôle service uniquement**. Le jeton ne doit jamais atteindre le
  navigateur de la personne, sinon la confirmation ne prouve rien.
- Admin : `admin_create_qr_link`, `admin_revoke_qr_link`, `admin_venue_ranking`,
  `admin_global_counter`, `admin_anonymize_preregistration`. Partenaire : `get_my_venue_stats`
  (ses lieux, des totaux).

**Changement de comportement** : les compteurs de zone (`get_zone_waitlist_status`,
`join_zone_waitlist`), donc **le seuil d’ouverture d’une ville**, ne comptent plus que les adresses
**confirmées**. Les préinscriptions déjà en base ne comptent plus tant qu’elles ne sont pas
confirmées. Vérifie avant d’appliquer :

```sql
select city, count(*) from public.preinscriptions group by city order by 2 desc;
```

**Limites à connaître**

- **Aucun service d’e-mail n’est branché.** Tant qu’aucun serveur n’appelle
  `issue_confirmation_token` et n’envoie le lien, personne n’est « validé » : le compteur validé
  reste à 0 et aucune zone ne s’ouvre.
- Le passage au statut `COMPTE_CRÉÉ` à la création du compte n’est pas implémenté.
- Les plafonds s’appuient sur les en-têtes `cf-connecting-ip` puis `x-forwarded-for` : **à vérifier
  sur le vrai serveur** (si les deux sont absents, tout le monde partage le même plafond).
  Plafonds : scans 30/h par appareil et 300/h par réseau ; inscriptions 5/h et 60/h.
- La réponse `already_registered` indique qu’une adresse ou un numéro est déjà inscrit (sans autre
  donnée) ; les plafonds limitent les essais en série.
- `join_zone_waitlist` (écran existant) n’a pas de plafond.
- L’âge est déclaratif.

### Ce que fait 0021

- `admin_regenerate_qr_link(lien)` : révoque le code et en émet un nouveau, **même lieu, même
  support**, en une seule opération. Rien n'est supprimé : l'ancien lien garde ses scans et ses
  préinscriptions, et les totaux du lieu (qui additionnent tous ses liens) ne bougent pas.
- `admin_qr_links(lieu)` : les codes d'un lieu (ou de tous), du plus récent au plus ancien, avec
  scans, préinscriptions et validées **par code**. Des totaux, jamais une personne.
- Les deux sont réservées à l'admin. Aucune table ni colonne ne change.

**Écrans admin du lot 4 (aucune migration)** : ils utilisent ce qui existe déjà. Un lieu créé depuis
l'écran « Lieux partenaires » est inséré directement dans `venues` (politique `venues_staff_write`,
admin seulement) sans propriétaire : c'est un prospect, son identifiant de lieu et son slug viennent
de la base ; son statut et son contact vont dans `venue_private`. Un partenaire ne peut ni créer de
lieu ni écrire dans `venue_private` (contrôlé dans `supabase/tests/local/rls.test.sql`). Le rattachement
d'un compte partenaire reste `admin_add_venue_member`.

**Après application** (SQL Editor, rôle service) :

```sql
-- statut et contact d’un lieu
insert into public.venue_private (venue_id, status, contact_name, contact_email)
values ('<uuid du lieu>', 'active', 'Prénom Nom', 'contact@exemple.fr')
on conflict (venue_id) do update
  set status = excluded.status, contact_name = excluded.contact_name,
      contact_email = excluded.contact_email, updated_at = now();
-- un code par support (coaster, stand, poster, table, plaque, sticker)
select public.admin_create_qr_link('<uuid du lieu>', 'coaster');
-- chiffres
select * from public.admin_venue_ranking();
select public.admin_global_counter();
-- demande de suppression d’une personne
select public.admin_anonymize_preregistration('adresse@exemple.fr');
```

### Ce que fait 0022 (TÉCAP PRO v1 : fiche, rôles, offres, intérêt)

- **Fiche du lieu** : catégorie (`venue_category`), coordonnées (`latitude`/`longitude`, les deux
  ou aucune), logo, téléphone, site (`http(s)` seulement), infos pratiques, et `entitlements`
  (jsonb) **que rien ne lit** : réservé à de futures formules, modifiable par TÉCAP seulement,
  comme `plan`. Aucun prix, aucun moteur de formule.
- **Propriétaire ou équipe** : `venue_members.role` (`owner` par défaut, donc aucun changement pour
  l'existant). Seul un propriétaire modifie la fiche ; l'équipe gère événements et offres.
  `admin_set_member_role(lieu, utilisateur, rôle)` est réservée à l'admin.
- **Événements et offres** : champ `events.info` ; type d'offre (`happy_hour`, `student`,
  `free_entry`, `event`, `other`) et lien facultatif vers un événement **du même lieu**.
- **« Ça m'intéresse » / « J'y vais »** : table `event_interest`, un seul état par utilisateur et
  événement, écrite uniquement par `set_event_interest(événement, 'interested'|'going'|null)`
  (événement publié, lieu publié, pas terminé). Un utilisateur ne lit que ses propres lignes.
  `get_event_interest_summary(lieu)` donne des **totaux** aux membres du lieu et aux admins, sans
  identité. Ce sont des indicateurs d'intérêt, jamais une preuve de présence.
- **Choix de réutilisation** : pas de table `partner_accounts` (le rôle `partner` du profil et
  `venue_members` suffisent), pas de `venue_photos` (`photo_paths` existe), `preinscriptions`
  tient lieu de `preregistrations`. La lecture des fiches, événements et offres publiés reste
  réservée aux utilisateurs connectés, comme avant.

**Équipe d'un lieu** (écran admin « Lieux partenaires » après 0023, ou SQL avec le rôle service) :

```sql
-- un second compte rattaché au lieu, avec des droits réduits (événements et offres seulement)
select public.admin_add_venue_member('<uuid du lieu>', '<uuid du profil>');
select public.admin_set_member_role('<uuid du lieu>', '<uuid du profil>', 'staff');
-- rôles possibles : 'owner' (modifie la fiche) ou 'staff'
```

**Pour qu'un lieu apparaisse sur la carte** : il doit être publié (`is_published`) et avoir placé son
repère depuis la fiche PRO (latitude et longitude). Sans repère, il reste dans l'agenda et dans sa
fiche, mais pas sur la carte.

**Après application** : `select * from public.get_event_interest_summary();` (rôle service : vide
tant que personne n'a répondu).

### Ce que fait 0023 (finitions PRO v1)

- **Fichiers du lieu** : seuls un propriétaire (ou TÉCAP) ajoutent, remplacent ou suppriment des
  fichiers dans le dossier du lieu du bucket public `venue-photos`.
- **Limite d'intérêt** : au plus 30 changements par minute et par utilisateur (erreur `PT429`,
  HTTP 429). La table `interest_throttle` n'est lisible par personne.
- **Équipe** : `admin_venue_members`, `admin_add_venue_member_by_email` (compte existant seulement)
  et `admin_set_member_role` sont réservées à l'admin ; un lieu qui a une équipe garde toujours un propriétaire (ni rétrogradation ni retrait du
  dernier).

## 2. Actions manuelles liées à 0012

1. **Photos existantes** : les fichiers du bucket public `tecap-profile-photos` ne sont plus
   joignables par URL publique. Il faut les **ré-envoyer** depuis l'app (le nouveau flux écrit
   dans le bucket privé `profile-photos`). Les avatars du seed de développement (URLs externes
   écrites par le service role) continuent de s'afficher.
2. **Fonction edge `expire-statuses`** : la redéployer (elle appelle maintenant aussi
   `expire_catch_requests`). Vérifier que le cron `0 * * * *` est actif.
3. **Zones** (l'app propose les zones de `EXPO_PUBLIC_PILOT_ZONES`, par défaut
   `saint-brieuc,guingamp` ; le serveur reste la source de vérité de `is_open`) : `launch_areas` est la source de vérité. Saint-Brieuc est ouverte ; Guingamp et
   Rennes sont fermées. Pour ouvrir Guingamp (décision produit, à ne pas faire par défaut) :
   `update public.launch_areas set is_open = true where slug = 'guingamp';`
4. **Types** : régénérer `packages/supabase-types` avec la CLI Supabase une fois le projet
   réactivé (le fichier actuel est écrit à la main et décrit déjà les nouvelles RPC).
5. **Suppression de compte** : l'app doit supprimer les fichiers de l'utilisateur dans le
   stockage **avant** d'appeler `delete_own_account` (le SQL ne supprime pas les objets du
   stockage). Pas encore branché dans l'app (lot Profil).

## 3. Contrôles en lecture seule après application

À lancer dans l'éditeur SQL, un par un. Ce sont des `select` : ils ne modifient rien.

```sql
-- 3.1 RLS active sur toutes les tables publiques (attendu : 0 ligne)
select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity;

-- 3.2 Buckets privés (attendu : public = false pour les deux)
select id, public from storage.buckets where id in ('profile-photos', 'tecap-profile-photos');

-- 3.3 Aucune fonction SECURITY DEFINER appelable en anonyme, sauf la liste d'attente, le scan QR
--     et la préinscription (attendu : 0 ligne)
select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.prosecdef
  and p.proname not in ('get_rennes_waitlist_status','join_rennes_waitlist',
                        'get_zone_waitlist_status','join_zone_waitlist',
                        'record_qr_scan','register_preregistration','confirm_preregistration')
  and has_function_privilege('anon', p.oid, 'execute');

-- 3.4 Chaque fonction SECURITY DEFINER fixe son search_path (attendu : 0 ligne)
select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.prosecdef
  and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%');

-- 3.5 Pas d'écriture directe pour les clients sur les tables pilotées par RPC (attendu : false x6)
select has_table_privilege('authenticated','public.messages','insert'),
       has_table_privilege('authenticated','public.swipes','insert'),
       has_table_privilege('authenticated','public.blocks','insert'),
       has_table_privilege('authenticated','public.reports','insert'),
       has_table_privilege('authenticated','public.catch_tonight_requests','insert'),
       has_table_privilege('authenticated','public.likes_usage','update');

-- 3.6 Tables publiées en temps réel (attendu : au moins messages, matches,
--     catch_tonight_requests, notifications, evening_statuses, points_of_interest)
select tablename from pg_publication_tables where pubname = 'supabase_realtime' order by 1;

-- 3.7 Politiques des statuts (attendu : statuses_read, _insert_own, _update_own, _delete_own, _staff_all)
select policyname, cmd from pg_policies where schemaname = 'public' and tablename = 'evening_statuses';

-- 3.8b Positions arrondies à 2 décimales (attendu : 0 ligne)
select user_id from public.user_location_private
where latitude <> round(latitude, 2) or longitude <> round(longitude, 2);

-- 3.8c Une seule signature de la découverte (attendu : 1 ligne, 6 arguments)
select pronargs from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname = 'get_discover_candidates';

-- 3.8d Fonctions de conversation présentes (attendu : 2 lignes)
select proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and proname in ('get_conversation_summaries', 'get_conversation_messages');

-- 3.8 Zones et seuils
select slug, name, is_open, waitlist_threshold from public.launch_areas order by slug;
```

Complète avec les conseillers Supabase (Dashboard → Advisors → Security et Performance) et
corrige tout avertissement RLS ou `search_path` restant.

## 4. Parcours à essayer avec deux comptes de test

Utilise **deux adresses de test que tu contrôles**, jamais de vrais comptes. Coche chaque ligne
seulement si tu l'as réellement fait.

- [ ] Connexion par code email, déconnexion, reconnexion ; session expirée → retour à la connexion.
- [ ] Premier compte : écran « Crée ton profil » ; une date de naissance de mineur est refusée.
- [ ] Découvrir : un like ne plante pas ; le 26e like en 24 h est refusé côté serveur ; un
      dislike reste possible ; un like réciproque crée **un seul** match.
- [ ] Découvrir : filtres d'âge et de distance (la distance exige d'avoir partagé une position
      approximative), compteur de likes restants juste, message clair quand les 25 likes sont
      utilisés, état « tu as fait le tour » utile.
- [ ] Chat : messages paginés (faire défiler vers le haut charge les plus anciens), message
      reçu en direct, « Lu » après lecture par l'autre compte, reconnexion réseau sans message
      manquant ni doublon, composeur visible avec le clavier ouvert.
- [ ] Invitation reçue : carte dans la conversation, accepter / refuser / « autre chose »,
      mise à jour visible chez les deux comptes, invitation expirée non répondable.
- [ ] Chat : message envoyé ; coupure réseau puis retry → un seul message ; badge de non-lus juste.
- [ ] Blocage : l'autre personne disparaît de Découvrir, des matchs, des messages et des photos.
- [ ] Signalement : visible seulement du signalant. Blocage : la personne apparaît dans Profil >
      Personnes bloquées et peut être débloquée.
- [ ] Suppression de compte : photos supprimées du stockage, puis compte, puis déconnexion ; en cas
      d'échec, message clair et possibilité de réessayer.
- [ ] Boutique : bouton d'achat désactivé « Bientôt disponible », aucun avantage accordé.
- [ ] Invitation : envoi, acceptation / refus / « autre idée », mise à jour chez les deux, expiration.
- [ ] Statut : durée maximale 12 h, modifiable, supprimable, invisible pour une autre ville.
- [ ] Photo : envoi dans le bucket privé, affichage par URL signée, personne d'autre ne la voit
      sans être dans la même zone visible ou matché.
- [ ] Liste d'attente : choix de la zone (Saint-Brieuc / Guingamp), un seul comptage par email,
      mineurs refusés, aucun texte « Rennes ».
- [ ] Invitation : envoi depuis la conversation, une seule en attente par match, nouvelle tentative
      après coupure sans doublon.

## 5. Tests locaux (sans Supabase)

`supabase/tests/local/run.sh` crée une base PostgreSQL **jetable** (socket local dans un dossier
temporaire, aucun réseau), applique `stubs.sql` (équivalents minimaux des schémas `auth` et
`storage`) puis **toutes** les migrations dans l'ordre, puis `rls.test.sql`
(225 contrôles : isolation, blocages, quota, invitations, statuts, photos, intégrité des profils,
liste d'attente, partenaires, QR et préinscription, suppression de compte, droits anonymes). Tout est supprimé à la fin.

```bash
supabase/tests/local/run.sh                  # migrations + tests
MAX_MIGRATION=0011 supabase/tests/local/run.sh   # montre ce que 0012 corrige (échoue sur 0009)
KEEP=1 supabase/tests/local/run.sh           # garde la base pour l'inspecter
```

Limites : les schémas `auth` et `storage` sont des simulations ; Realtime, Edge Functions et le
vrai Storage ne sont pas testés. **Ne lance jamais `rls.test.sql` sur un projet réel** : il crée
des utilisateurs de test (dans une transaction annulée, mais ce n'est pas une raison de le faire
en production).
