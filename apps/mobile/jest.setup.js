// Cold starts and parallel suites make the first render slow; wait longer before an async
// query (findBy*, waitFor) gives up, so slow machines do not produce false failures.
const { configure } = require('@testing-library/react-native');

configure({ asyncUtilTimeout: 8000 });

// Reanimated runs on the UI thread; in tests its official mock applies animations instantly.
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  useReducedMotion: () => false,
}));
