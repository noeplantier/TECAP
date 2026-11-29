// Cold starts and parallel suites make the first render slow; wait longer before an async
// query (findBy*, waitFor) gives up, so slow machines do not produce false failures.
const { configure } = require('@testing-library/react-native');

configure({ asyncUtilTimeout: 8000 });
