import { visitWithAuth } from '../common';
import { standardUser } from '../users';
import type { Cycle, PageObject, ProposalFixture } from './types';

// Marks a step in the Cypress log, so a failure in a long flow shows which page it was on.
export const step = (name: string, body: () => void) => {
  cy.log(`**${name}**`);
  body();
};

// Stub out S3 document upload to not require local setup for description/technical/science document upload
export const stubDocumentUpload = () => {
  cy.intercept({ method: 'PUT', url: /X-Amz-Signature=/ }, { statusCode: 200 }).as(
    'documentUpload'
  );
};

const verifyOnLandingPage = () => cy.findByRole('button', { name: 'Submission' });

// For waits on a backend response: longer than the 60s that test deployments let the app wait
// for one (REQUEST_TIMEOUT_MS), so a slow backend fails as a request timeout, not as a missing element
export const BACKEND_TIMEOUT = 70000;

// TEMPORARY (calibrator investigation): how long to wait for the calibrator. Longer than the 5
// minutes the CI e2e deployment now gives the app for a request (REQUEST_TIMEOUT_MS in
// .gitlab-ci.yml), so the first lookup either answers or times out in the app before the test
// gives up, and the lookup log shows which. Revert to BACKEND_TIMEOUT afterwards.
export const CALIBRATOR_TIMEOUT = 320000;

const verifyOnPage = (page: PageObject) => cy.findByRole('heading', { name: page.heading });

// Logs in and starts a new proposal in the given cycle, up to the title entry.
export const startProposal = (user: typeof standardUser, cycle: Cycle) => {
  visitWithAuth(user);
  cy.findByRole('button', { name: 'Submission' }).click();
  cy.findByRole('dialog', { name: 'Cycle Selection' }).within(() => {
    cy.findByRole('button', { name: cycle.option, timeout: BACKEND_TIMEOUT }).click();
    cy.findByRole('button', { name: 'Confirm' }).click();
  });
};

// Creates the started proposal with the fixture's title, and stores its ID as the '@proposalId'
// alias.
export const finishCreatingProposal = (cycle: Cycle, proposal: ProposalFixture) => {
  cy.findByRole('textbox', { name: 'Title' }).type(proposal.title);
  cy.findByRole('button', { name: 'Create' }).click();
  // Waits on the real backend creating the proposal, so allow longer than the default
  cy.findByText(cycle.createdMessage, { timeout: BACKEND_TIMEOUT });
  // The footer shows the new proposal's ID once it has been created
  cy.findByText(/^Submission ID: \S+/)
    .invoke('text')
    .then((text) => text.replace('Submission ID:', '').trim())
    .as('proposalId');
  verifyOnPage(cycle.pageAfterCreate);
};

// Creates a proposal in the given cycle with the fixture's title through the UI, and stores its
// ID as the '@proposalId' alias.
export const createProposal = (
  user: typeof standardUser,
  cycle: Cycle,
  proposal: ProposalFixture
) => {
  startProposal(user, cycle);
  finishCreatingProposal(cycle, proposal);
};

// Every status indicator has the accessible name "Page Status", so pick the one whose caption
// is the page's name.
export const goToPage = (page: PageObject) => {
  cy.findAllByRole('button', { name: 'Page Status' })
    // The caption starts with the status icon's text (e.g. "!" while the page has errors), so
    // match on how it ends
    .filter((_, button) => (button.textContent ?? '').trim().endsWith(page.name))
    .click();
  verifyOnPage(page);
};

// Runs fill() for every page, in order.
export const fillPages = (pages: PageObject[], proposal: ProposalFixture) =>
  pages.forEach((page) =>
    step(`Fill ${page.name}`, () => {
      goToPage(page);
      page.fill(proposal);
    })
  );

// Runs verify() for every page, in order.
export const verifyPages = (pages: PageObject[], proposal: ProposalFixture, context: string) =>
  pages.forEach((page) =>
    step(`Verify ${page.name} (${context})`, () => {
      goToPage(page);
      page.verify(proposal);
    })
  );

// Goes back to the landing page and waits for the save that leaving the editor triggers.
export const saveAndExit = () => {
  // TODO: We have to intercept the call here to check for successful save as there is currently no
  //  indication to the user in the UI that a proposal has been saved when exiting proposal editor
  cy.intercept('PUT', '**/pht/prsls/*').as('saveOnExit');
  cy.findByRole('button', { name: 'Home' }).click();
  cy.wait('@saveOnExit').its('response.statusCode').should('eq', 200);
  verifyOnLandingPage();
};

// Validates and submits the proposal, then checks the landing page lists it.
export const validateAndSubmit = (cycle: Cycle, proposal: ProposalFixture) => {
  cy.findByRole('button', { name: 'Validate / Submit' }).click();
  // Validation and submission run on the backend, so allow longer than the default
  cy.findByText(cycle.validMessage, { timeout: BACKEND_TIMEOUT });
  cy.findByRole('button', { name: 'Confirm Submission' }).click();
  cy.findByText('Submission was successful', { timeout: BACKEND_TIMEOUT });
  verifyOnLandingPage();
  cy.get<string>('@proposalId').then((id) => {
    cy.findByRole('textbox', { name: 'Search' }).type(id);
  });
  cy.findByRole('table', { timeout: BACKEND_TIMEOUT }).findByRole('row', {
    name: new RegExp(proposal.title)
  });
  // TODO: Enable once the submission logic is revised (around BTN-3270), as the landing page
  //  doesn't currently show the submitted status
  // .findByText(/^submitted$/i);
};

// Reloads the app and reopens the proposal from the landing page, so everything shown
// afterwards comes from the backend rather than from the app's in-memory state.
export const reopenFromBackend = (cycle: Cycle) => {
  cy.reload();
  verifyOnLandingPage();
  cy.get<string>('@proposalId').then((id) => {
    cy.findByRole('textbox', { name: 'Search' }).type(id);
  });
  // Proposal IDs are unique, so exactly one proposal is left to edit. The button reads
  // "Edit proposal" or "Edit Science Verification Idea" depending on the landing page's cycle.
  cy.findByRole('button', { name: /^Edit /, timeout: BACKEND_TIMEOUT }).click();
  verifyOnPage(cycle.pageAfterOpen);
};
