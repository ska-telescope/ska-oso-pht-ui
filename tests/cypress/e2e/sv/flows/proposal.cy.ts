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

// The app looks the calibrators up from oso-services, retries a failed lookup once, and has none
// if the retry fails too (see lookupCalibrators). The flow has occasionally failed in CI with an
// empty calibrator: oso-services downloads the IERS table on its first lookup, and when that
// download fails each lookup returns a 500 after about 40s. So this records each lookup, adds them
// to a failure's message, and (afterEach) writes them to the artefacts for passing tests too, to
// show what the backend did. Each records its status, how long it took, and the calibrators or
// oso-services' error, or how long it had been waiting if still unanswered. Start times are UTC,
// to match the oso-services log that stop-js-e2e-test keeps.
const CALIBRATOR_LOOKUPS_FILE = 'tests/cypress/artefacts/calibrator-lookups.txt';

type LookupType = { started: Date; query: string; outcome?: string };
let lookups: LookupType[] = [];

const describeBody = (text: string): string => {
  let body: unknown = text;
  try {
    body = JSON.parse(text);
  } catch {
    // not JSON (uvicorn's own 500 is plain text), so keep the text
  }
  if (Array.isArray(body)) {
    const names = body.map((item) => item?.calibrator?.name ?? '?');
    return `calibrators [${names.join(', ')}]`;
  }
  const detail = (body as { detail?: unknown } | null)?.detail;
  const shown = typeof body === 'string' ? body : JSON.stringify(detail ?? body);
  return `body ${shown.slice(0, 300)}`;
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

// Watches the app's own requests (axios uses XMLHttpRequest) rather than using cy.intercept: with
// Chrome, an intercept's response callback fails the test if no response arrives within 30s, and
// its after:response event didn't fire for oso-services' 500s. This sees every outcome the app
// sees: the response, or the app's timeout, or an abort (a page reload). Each page load gets a new
// window, so it's done again on every load
const CALIBRATORS_URL = /\/calibrators\?/;

const watchCalibratorLookups = (win: Window & typeof globalThis) => {
  const proto = win.XMLHttpRequest.prototype;
  const { open, send } = proto;
  const urls = new WeakMap<XMLHttpRequest, string>();

  // open has two overloads, so take its arguments as they come and pass them on unchanged
  proto.open = function (this: XMLHttpRequest, ...args: unknown[]) {
    urls.set(this, String(args[1]));
    return Reflect.apply(open, this, args);
  } as XMLHttpRequest['open'];
  proto.send = function (this: XMLHttpRequest, ...args: Parameters<XMLHttpRequest['send']>) {
    const url = urls.get(this);
    if (url && CALIBRATORS_URL.test(url)) {
      const lookup: LookupType = {
        started: new Date(),
        query: new URL(url, win.location.href).search
      };
      lookups.push(lookup);
      logLookup(`lookup started ${lookup.query}`);
      const elapsed = () => Date.now() - lookup.started.getTime();
      const settle = (outcome: string) => {
        lookup.outcome = outcome;
        logLookup(outcome);
      };
      this.addEventListener('load', () =>
        settle(`${this.status} after ${elapsed()}ms, ${describeBody(this.responseText)}`)
      );
      this.addEventListener('timeout', () => settle(`app timed out after ${elapsed()}ms`));
      this.addEventListener('abort', () => settle(`aborted after ${elapsed()}ms`));
      this.addEventListener('error', () => settle(`network error after ${elapsed()}ms`));
    }
    return Reflect.apply(send, this, args);
  };
};

const recordCalibratorLookups = () => {
  lookups = [];
  cy.on('window:before:load', watchCalibratorLookups);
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
