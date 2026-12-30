// Stands in for the `obsidian` package in unit tests. The real one only has
// types and a runtime that needs the app, so tests get the few helpers the
// tested code uses. Add to it when a tested module needs another one, and
// check that it behaves like Obsidian's for the cases the tests cover.
import moment from 'moment';

export { moment };

/**
 * Imported by modules that are tested for other functions. Calling it fails,
 * so no test can pass against a copy that differs from Obsidian's.
 */
export function getLinkpath() {
	throw new Error('getLinkpath is not available in unit tests. Add a real stand-in first.');
}
