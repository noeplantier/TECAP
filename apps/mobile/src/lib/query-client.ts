import { focusManager, QueryClient } from '@tanstack/react-query';
import { AppState, Platform } from 'react-native';
import { describeError } from '../services/errors';

/**
 * `networkMode: 'always'` makes a failed request surface as an error the screen can show with a
 * retry button, instead of pausing forever offline behind a spinner.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      networkMode: 'always',
      retry: (failureCount, error) => failureCount < 1 && describeError(error).retryable,
    },
    mutations: { networkMode: 'always', retry: false },
  },
});

// Refetch stale data when the app returns to the foreground (browsers handle this natively).
if (Platform.OS !== 'web') {
  focusManager.setEventListener((handleFocus) => {
    const subscription = AppState.addEventListener('change', (state) =>
      handleFocus(state === 'active'),
    );
    return () => subscription.remove();
  });
}
