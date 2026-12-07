import { clearLocalStorage } from '../../../support/common';
import { standardUser } from '../../../support/users';
import { SV_PROPOSALS } from '../../../support/editor/data/sv';
import { SV_CYCLE } from '../../../support/editor/cycles';
import {
  createProposal,
  fillPages,
  reopenFromBackend,
  saveAndExit,
  step,
  stubDocumentUpload,
  validateAndSubmit,
  verifyPages
} from '../../../support/editor/editorActions';

// The app looks the calibrator up from oso-services once, and has none if that lookup fails (see
// lookupCalibrators). The flow has occasionally failed in CI with an empty calibrator, so this
// records each lookup, adds them to a failure's message, and (afterEach) writes them to the
// artefacts for passing tests too, to show what the backend did. Start times are UTC, to match
// the oso-services log that stop-js-e2e-test keeps.
//
// TEMPORARY (calibrator investigation): CI e2e now lets the app wait 5 minutes for a lookup (see
// CALIBRATOR_TIMEOUT), to tell a slow lookup (a response arrives, however late) from one that never
// returns (still "no response" when the app gives up or the test ends). Each lookup records its
// status, how long it took, and the calibrators or oso-services' error detail. One still waiting
// says how long it had been waiting when reported.
const CALIBRATOR_LOOKUPS_FILE = 'tests/cypress/artefacts/calibrator-lookups.txt';

type LookupType = { started: Date; query: string; outcome?: string };
let lookups: LookupType[] = [];

const describeBody = (body: unknown): string => {
  if (Array.isArray(body)) {
    const names = body.map((item) => item?.calibrator?.name ?? '?');
    return `calibrators [${names.join(', ')}]`;
  }
  const detail = (body as { detail?: unknown } | null)?.detail;
  const text = typeof body === 'string' ? body : JSON.stringify(detail ?? body);
  return `body ${text?.slice(0, 300)}`;
};

const describeLookup = ({ started, query, outcome }: LookupType) =>
  `${started.toISOString()} ${query}: ${
    outcome ?? `no response, still waiting after ${Date.now() - started.getTime()}ms`
  }`;

const describeLookups = () => lookups.map(describeLookup);

// To the command log as well, to see when each happened. A late response can come after its
// test has ended, when there is no command to log against, so failing to log is ignored
const logLookup = (message: string) => {
  try {
    Cypress.log({ name: 'calibrators', message });
  } catch {
    // ignored, see above
  }
};

const recordCalibratorLookups = () => {
  lookups = [];
  cy.intercept('POST', /\/calibrators\?/, (req) => {
    const lookup: LookupType = { started: new Date(), query: new URL(req.url).search };
    lookups.push(lookup);
    logLookup(`lookup started ${lookup.query}`);
    // A lookup the browser cancels (the app's timeout, or a page reload) gets no response here, so
    // it stays "no response" with the time it had been waiting
    req.continue((res) => {
      const elapsed = Date.now() - lookup.started.getTime();
      lookup.outcome = `${res.statusCode} after ${elapsed}ms, ${describeBody(res.body)}`;
      logLookup(lookup.outcome);
    });
  });
  cy.on('fail', (error) => {
    const original = error.message;
    const described = describeLookups();
    error.message += `\nCalibrator lookups: ${described.length ? described.join('; ') : 'none'}`;
    // Cypress reports the stack, which already starts with the original message
    error.stack = error.stack?.replace(original, error.message);
    throw error;
  });
};

// One test per observing mode, each covering the whole flow. Retries are off because a retry
// would repeat the flow from the start and create another proposal.
describe('SV proposal flow', { retries: 0 }, () => {
  afterEach(() => {
    const test = Cypress.currentTest;
    cy.writeFile(
      CALIBRATOR_LOOKUPS_FILE,
      `${test.title}\n${
        describeLookups()
          .map((lookup) => `  ${lookup}\n`)
          .join('') || '  none\n'
      }`,
      { flag: 'a+' }
    );
    clearLocalStorage();
  });

  // Continuum: XTP-96352, Spectral: XTP-96345, PST: XTP-96353
  SV_PROPOSALS.map((buildProposal) => buildProposal()).forEach((proposal) => {
    it(`${proposal.details.observingMode}: creates an SV proposal, keeps its values through navigation and reload, and submits it`, () => {
      stubDocumentUpload();
      recordCalibratorLookups();

      step('Create', () => createProposal(standardUser, SV_CYCLE, proposal));
      fillPages(SV_CYCLE.pages, proposal);
      verifyPages(SV_CYCLE.pages, proposal, 'after navigation');

      saveAndExit();
      reopenFromBackend(SV_CYCLE);
      verifyPages(SV_CYCLE.pages, proposal, 'after reload');

      step('Submit', () => validateAndSubmit(SV_CYCLE, proposal));
    });
  });
});
