import { loginAsUser, userMenuButton } from './auth';

// visitWithAuth logs in via a real MSAL session (see auth.js's loginAsUser) and then
// does its own cy.visit() on top of that restored session - login itself no longer happens here.
export const visitWithAuth = (user) => {
  loginAsUser(user.username);
  cy.visit('/');
};

// IMPROVEMENT  move cy. commands out of this file into cypress.js and create a function for it

export const initializeUserNotLoggedIn = () => {
  cy.visit('/', {
    onBeforeLoad(win) {
      win.localStorage.setItem('proposal:noLogin', 'true');
    }
  });
};

export const clearLocalStorage = () => {
  cy.window().then((win) => {
    win.localStorage.clear();
  });
};

export const mockOSDAPI = () => {
  cy.intercept('GET', '**/osd/cycles').as('mockOSDData');
  // GetOSDCycles also fetches ODT configuration alongside OSD cycles (see BTN-3416) - without
  // this intercept the real request fails, GetOSDCycles rejects the whole Promise.all, and no
  // cycle policies ever load.
  cy.intercept('GET', '**/odt/configuration').as('mockODTConfiguration');
};

/*----------------------------------------------------------------------*/

// Elements are found by their names, fields by their labels
export const button = (name, options) => cy.findByRole('button', { name, ...options });

export const pageConfirmed = (label) => cy.get('#pageTitle').contains(label);

export const clickUserMenu = () => userMenuButton().should('be.visible').click();

/*----------------------------------------------------------------------*/

// The user menu's items are named as they are shown, e.g. 'Panel Management'
export const clickNav = (menuItem, title) => {
  cy.findByRole('menuitem', { name: menuItem }).click();
  if (title.length) {
    pageConfirmed(title);
  }
};

/*----------------------------------------------------------------------*/

export const clickSignINBtns = (menuItem, title) => {
  clickUserMenu();
  clickNav(menuItem, title);
};
export const clickUserMenuOverview = () => clickSignINBtns('Overview', 'OVERVIEW');
export const clickUserMenuProposals = () => clickSignINBtns('Submissions', '');
export const clickUserMenuPanels = () => clickSignINBtns('Panel Management', 'PANEL MANAGEMENT');
// The reviews page's title depends on the real reviewable list's own cycle data (see
// ReviewListPage.tsx's reviewListIsSV comment) - it's not a fixed string, so skip the title check
// there the same way clickUserMenuProposals already does for its own destination page.
export const clickUserMenuReviews = () => clickSignINBtns('Panel Reviews', '');
export const clickUserMenuDecisions = () => clickSignINBtns('Review Decisions', 'REVIEW DECISIONS');

/*----------------------------------------------------------------------*/

// A closed menu's items are hidden, so they aren't found by role
function verifyUserMenu(menuItem, shouldExist) {
  cy.findByRole('menuitem', { name: menuItem }).should(shouldExist ? 'be.visible' : 'not.exist');
}
export const verifyUserMenuOverview = (exists) => verifyUserMenu('Overview', exists);
export const verifyUserMenuProposals = (exists) => verifyUserMenu('Submissions', exists);
export const verifyUserMenuPanels = (exists) => verifyUserMenu('Panel Management', exists);
export const verifyUserMenuReviews = (exists) => verifyUserMenu('Panel Reviews', exists);
export const verifyUserMenuDecisions = (exists) => verifyUserMenu('Review Decisions', exists);
