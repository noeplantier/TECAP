# TÉCAP, application web installable (PWA)

Ce document décrit ce qui est livré, ce qui a été vérifié et ce qui ne l'a pas été. Une PWA n'est
pas l'application native : elle s'installe depuis le navigateur, s'ouvre en plein écran, mais
n'a ni notifications push, ni accès aux API natives, ni distribution par les magasins.

## Fichiers

| Fichier                                            | Rôle                                                                         |
| -------------------------------------------------- | ---------------------------------------------------------------------------- |
| `apps/mobile/assets/brand/logotecap.jpeg`          | Logo officiel (1254 × 1254), source unique de toutes les icônes              |
| `apps/mobile/scripts/generate-icons.mjs`           | Génère les icônes depuis le logo (`pnpm --filter @tecap/mobile run icons`)   |
| `apps/mobile/public/icons/*`                       | `icon-192`, `icon-512`, `icon-maskable-512` (PNG opaques)                    |
| `apps/mobile/public/apple-touch-icon.png`          | 180 × 180, opaque (iOS)                                                      |
| `apps/mobile/public/favicon.ico`, `favicon-32.png` | Favicon (16/32/48 dans le `.ico`)                                            |
| `apps/mobile/public/manifest.webmanifest`          | Nom, portée, affichage `standalone`, couleurs, icônes                        |
| `apps/mobile/public/index.html`                    | Gabarit de la page : manifest, thème, iOS, `viewport-fit=cover`, zones sûres |
| `apps/mobile/public/sw.js`                         | Service worker                                                               |
| `apps/mobile/public/offline.html`                  | Page affichée hors connexion                                                 |
| `apps/mobile/src/lib/pwa.ts`                       | Enregistrement, invite d'installation, mise à jour                           |
| `apps/mobile/src/components/pwa/PwaPrompts.tsx`    | Carte « Installer TÉCAP » et message de mise à jour                          |
| `netlify.toml`                                     | En-têtes (manifest, service worker, cache des bundles)                       |

`expo export` copie `public/` tel quel dans `dist/`. Les icônes sont versionnées : le script ne
s'exécute qu'à la demande, jamais au build.

Le logo fourni est une icône d'application (carré arrondi lumineux sur fond noir). Il sert tel
quel pour les icônes `any` et l'icône iOS. Pour l'icône `maskable`, il est réduit à 64 % et posé
sur son propre fond (noir), de sorte que le masque d'Android (cercle de 80 %) ne coupe rien : un
test vérifie pixel par pixel que tout ce qui est hors de ce cercle est du fond uni. Le wordmark
du logo dans l'application (`BrandLogo`) n'a pas été modifié : le fichier fourni n'est pas un
logotype horizontal.

## Ce que fait le service worker

- **Pages** : jamais stockées. En ligne, la page courante ; hors ligne, `offline.html`.
- **Fichiers statiques** (`/_expo/static/`, `/assets/`, `/icons/`, polices, images) : servis depuis
  le cache puis rafraîchis en arrière-plan (_stale-while-revalidate_).
- **Autres requêtes GET du même domaine** : réseau d'abord, dernière réponse valide en secours.
- **Jamais touché** : tout autre domaine (la base de données et la connexion ne passent donc jamais
  par lui), les requêtes avec `Authorization`, les méthodes autres que GET, `/sw.js`, le manifest,
  `/auth`, `/j` (arrivée par QR), `/confirm`, `/api`, `/rest`, `/functions`.
- **Jamais gardé** : une réponse qui n'est pas un 200 du même domaine, qui pose un cookie ou dont
  `Cache-Control` contient `private` ou `no-store`. Aucune donnée personnelle n'est mise en cache.
- **Versions** : les caches s'appellent `tecap-static-<VERSION>` et `tecap-data-<VERSION>`. Changer
  `VERSION` dans `sw.js` supprime les anciens à l'activation. Les bundles ont un hash dans leur
  nom : un nouveau déploiement n'a pas besoin de changer `VERSION` pour servir de nouveaux fichiers.

## Enregistrement et mise à jour

Le worker n'est enregistré que si les trois conditions sont réunies : build de production, **https**
et navigateur compatible. Sur `localhost` en `http`, il n'est donc pas enregistré, volontairement.

Quand une nouvelle version est installée, elle **attend** : l'application affiche « Une nouvelle
version de TÉCAP est disponible » avec un bouton « Mettre à jour ». Au clic, le worker prend la main
et la page se recharge. Rien ne change sous les pieds de la personne sans son accord. La toute
première installation n'affiche pas de message.

## Installation

- Chrome et Android : l'événement `beforeinstallprompt` est gardé et déclenché par le bouton
  « Installer TÉCAP » (carte dans le profil et à la fin de la préinscription).
- iPhone et iPad : aucune invite n'existe ; la carte affiche les trois gestes (Partager,
  « Sur l'écran d'accueil », Ajouter).
- Déjà installée (`display-mode: standalone` ou `navigator.standalone`) : la carte est masquée.
- Applications natives : rien ne s'affiche.

## Netlify

`/sw.js`, `/index.html` et `/offline.html` en `no-cache` (sinon une mise à jour n'arrive jamais) ;
le manifest en `application/manifest+json` ; `/_expo/static/*` et `/assets/*` en `immutable` (noms
hachés) ; `/icons/*` un jour. La règle de repli vers `/index.html` reste en dernier : les fichiers
qui existent sont servis tels quels.

## Vérifié, et non vérifié

**Vérifié (tests automatiques)** : manifest valide (champs, couleurs identiques au thème, icônes
existantes, tailles annoncées, opaques, maskable dans la zone sûre) ; favicon ; page (liens,
méta iOS, zones sûres) ; page hors ligne autonome ; en-têtes Netlify ; comportement du vrai
`sw.js` dans un bac à sable (précache, activation, nettoyage des anciens caches, pages, statiques,
ce qui n'est jamais touché ni gardé, secours hors ligne) ; conditions d'enregistrement, invite,
iOS, standalone, mise à jour.

**Vérifié à la main en local, dans le navigateur du panneau** : la page exportée charge, le manifest et
les trois icônes se téléchargent avec les bonnes dimensions, le thème, la langue, les liens
d'icônes et le fond sont ceux attendus, et le worker n'est pas enregistré en `http`. Ce navigateur refuse l'enregistrement sur `http` ; en https, voir plus bas.

**Vérifié le 6 décembre 2026 sur le site déployé** (`https://tecapmobile.netlify.app`, lecture
seule, navigateur du panneau) :

- tous les fichiers (page, `sw.js`, manifest, page hors ligne, icônes, favicon) répondent en 200
  avec le bon type ; le repli de l'application fonctionne sur `/j/<code>` ;
- les en-têtes sont ceux de `netlify.toml` : `no-cache` et `Service-Worker-Allowed: /` sur
  `sw.js`, `no-cache` sur la page et la page hors ligne, `application/manifest+json`,
  `immutable` sur le bundle, un jour sur les icônes ;
- le worker s'enregistre tout seul en https, passe à l'état « activated », avec la portée `/` et un
  contrôleur actif ; son cache `tecap-static-v1` contient la page hors ligne, l'icône, le bundle et
  la police, et rien d'autre : ni page HTML, ni réponse d'un autre domaine ; aucune erreur dans la
  console.

**Non vérifié** :

- le mode hors ligne réel : la page hors ligne est bien en cache, mais son affichage au rechargement
  sans réseau n'a été vu que dans le bac à sable (le navigateur du panneau ne permet pas de couper
  le réseau) ;
- la mise à jour : le message « nouvelle version » n'a été vu que dans les tests ; il faudrait un
  second déploiement ;
- l'installation sur un vrai téléphone (Android, iPhone), l'invite d'installation, l'aspect de
  l'icône masquée et de l'écran de lancement, les zones sûres sur un appareil à encoche ;
- Lighthouse (non lancé : l'outil n'est pas une dépendance du dépôt).

## Contrôle manuel après déploiement

1. Ouvrir le site en https dans Chrome, DevTools, Application, Manifest : aucune erreur, icônes
   affichées, « Installable » ; Service Workers : `sw.js` activé.
2. Lighthouse, catégorie « Progressive Web App » (ou le contrôle d'installabilité de DevTools).
3. DevTools, Network, « Offline », recharger : la page « Tu es hors connexion » s'affiche.
4. Prévisualiser `icon-maskable-512.png` sur <https://maskable.app/editor> : le logo reste entier
   sur tous les masques.
5. Android : « Installer TÉCAP » ouvre l'invite ; l'application se lance en plein écran sans barre.
6. iPhone (Safari) : Partager, « Sur l'écran d'accueil » ; l'icône est celle du logo, pas un
   aperçu de page ; l'application se lance en plein écran, le contenu ne passe pas sous
   l'encoche ni la barre d'accueil.
7. Déployer une seconde version : le message « Nouvelle version » apparaît ; le bouton recharge.
8. Vérifier dans Application, Cache Storage, qu'aucune page ni réponse de la base n'est stockée.

## Limites connues

- Sans réseau, l'application ne montre que la page hors ligne : les données viennent du serveur et
  ne sont volontairement pas conservées.
- iOS ne propose pas d'invite d'installation et peut effacer les données d'un site peu utilisé ;
  les notifications push web n'y fonctionnent qu'une fois l'application installée, et ne sont pas
  mises en place ici.
- Aucune capture d'écran n'est déclarée dans le manifest : aucune n'a été prise.
