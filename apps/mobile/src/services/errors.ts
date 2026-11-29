export type ErrorKind =
  'network' | 'session' | 'permission' | 'validation' | 'unavailable' | 'unknown';

export type DescribedError = {
  kind: ErrorKind;
  /** Honest, user-facing French message. Never a raw server string. */
  message: string;
  retryable: boolean;
};

type ErrorLike = { name?: unknown; message?: unknown; code?: unknown; status?: unknown };

function asErrorLike(error: unknown): ErrorLike {
  return typeof error === 'object' && error !== null ? (error as ErrorLike) : {};
}

const NETWORK_PATTERN =
  /network request failed|failed to fetch|fetch failed|networkerror|load failed|timeout|timed out|offline/i;

/** Maps any thrown value to a stable kind and an honest message to show in the UI. */
export function describeError(error: unknown): DescribedError {
  const { name, message, code, status } = asErrorLike(error);
  const text = typeof message === 'string' ? message : '';
  const codeText = typeof code === 'string' ? code : '';

  if (name === 'BackendUnavailableError') {
    return {
      kind: 'unavailable',
      message: 'Le serveur TÉCAP n’est pas activé dans cette version.',
      retryable: false,
    };
  }
  if (name === 'ConversationUnavailableError') {
    return {
      kind: 'permission',
      message: 'Cette conversation n’est plus disponible.',
      retryable: false,
    };
  }
  if (name === 'SessionMissingError' || status === 401 || /jwt expired|invalid jwt/i.test(text)) {
    return {
      kind: 'session',
      message: 'Ta session a expiré. Reconnecte-toi pour continuer.',
      retryable: false,
    };
  }
  if (
    name === 'AuthRetryableFetchError' ||
    (error instanceof TypeError && NETWORK_PATTERN.test(text)) ||
    NETWORK_PATTERN.test(text)
  ) {
    return {
      kind: 'network',
      message: 'Connexion impossible. Vérifie ton réseau puis réessaie.',
      retryable: true,
    };
  }
  if (status === 429 || /rate limit|too many/i.test(text)) {
    return {
      kind: 'validation',
      message: 'Trop de tentatives. Patiente un instant puis réessaie.',
      retryable: false,
    };
  }
  if (name === 'AuthApiError' && /token|otp|expired|invalid/i.test(text)) {
    return {
      kind: 'validation',
      message: 'Code invalide ou expiré. Demande un nouveau code.',
      retryable: false,
    };
  }
  if (codeText === '42501' || status === 403) {
    return {
      kind: 'permission',
      message: 'Cette action n’est pas autorisée pour ton compte.',
      retryable: false,
    };
  }
  if (codeText === '22023' || codeText === '23514' || codeText === '22P02') {
    return {
      kind: 'validation',
      message: 'Les informations envoyées ne sont pas valides.',
      retryable: false,
    };
  }
  return {
    kind: 'unknown',
    message: 'Une erreur est survenue. Réessaie dans un instant.',
    retryable: true,
  };
}
