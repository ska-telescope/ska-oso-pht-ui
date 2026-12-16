Changelog
~~~~~~~~~

All notable changes to this project will be documented in this file.
This project adheres to [Semantic Versioning](http://semver.org/).

UNRELEASED
----------
* Changed: Add a display only spectral resolution to observations page.
* Changed: Tidyup of a number of long standing typescript errors and warnings.
* Changed: CI tag pipelines deploy their e2e tests to their own namespace, rather than the one their commit's branch pipeline used
* Changed: Table Review has been made consistent. Submitting a row now sends the decisionRank. Scores are rounded to one decimal place before ranking, and proposals that previously had different scores can now tie.
* Changed: e2e test auth moved into the test framework; Indigo token renewal uses a new `auth-callback.html` page (register `<app URL>auth-callback.html` as an Indigo redirect URI)
* Added: Indigo smoke tests, a REQUEST_TIMEOUT_MS setting (default 20s, 60s for CI e2e deployments), and --clean-db for local e2e runs
* Changed: CI runs the e2e tests as parallel jobs
* Added: CI runs the Indigo smoke tests after dev, integration and staging deployments
* Changed: CI now defaults to Cypress only being included for the e2e test and smoke test jobs which make use of it. For all other jobs the default is that it isn't downloaded.
* Bugfix: Editing an observation keeps its data product settings, except that a PST mode change resets PST settings and a central frequency change recalculates image and pixel sizes.
* Refactor: Migrated Description, Targets, Linking and Calibrations to use RHF and Zod validation
* Bugfix: Keep the automatic-save timer running when page renders update its callback
* Bugfix: The edit target dialog cannot be confirmed while the velocity or redshift is invalid
* Bugfix: Calibration notes edited while calibrators are being looked up are kept
* Dependency update: Sensitivity Calculator v12.0.2
* Library update: SKA GUI Components v4.1.0
* Changed: Target name resolution error improved and shown in a pop-up
* Changed: Do not allow duplicate target names when adding multiple targets
* Bugfix: Page now scrolls to top after proposal selection
* Changed: ska-oso-services dependency updated to v17.2.2
* Changed: Improved validation summary output
* Changed: Notify user of successful save when manually saving a proposal
* Added: Support for sharing proposals via IDs in the URL


11.1.1
----------
* Bugfix: Translation files moved from `public` to `src` to avoid display text caching
* Bugfix: Page now scrolls to top after proposal selection 

11.1.0
----------

* Changed: The backend proposal types are now the PDM types generated from the ska-oso-services OpenAPI specification (`make models`, output in `src/generated`), using the same generator as the ODT UI (BTN-3588)
* Dependency update: OSO services v17.1.0

11.0.1
----------

* Changed: Update Docker base images to `ska-build-node-ubuntu26:1.1.2` and `ska-webserver:1.1.2` (BTN-3551)

11.0.0
----------

Many changes, bugfixes and improvements in preparation for the SV Call, as detailed below:

* Bugfix: Base number of allowed targets on the cycle policy instead of hardcoded number
* Changed: PHT validate and submit logic now follows same pattern as the SV tool  
* Changed: Migrated from yarn classic (1.22.22) to yarn 4.12.0, simplified the Makefile and .gitlab-ci.yml to rely on the SKAO shared templates and .make targets, and updated .make submodule to latest master
* Changed: Updated Dockerfile base images to ska-build-node-ubuntu26:1.0.2 and ska-webserver:1.0.2, and bumped JS/TS dependencies (vite, esbuild, mocha, nyc, and others) to clear known vulnerabilities
* Changed: Upgraded TypeScript from 5.1.6 to 6.x and moved it, `@types/papaparse`, `react-test-renderer` and `@badeball/cypress-cucumber-preprocessor` to `devDependencies`; removed the unused `bundle-loader`, `json-loader`, `path-browserify` and `dotenv` dependencies; pinned `js-yaml` to 4.3.2+ and `serialize-javascript` to 7.1.2+ to clear high-severity advisories (BTN-3551)
* Changed: Replaced the deprecated `@ska-telescope/ska-gui-local-storage` with an in-app Redux store providing the same `StoreProvider` and `storageObject.useStore()` API (BTN-3551)
* Changed: Upgraded to React 19, `@ska-telescope/ska-gui-components` 3.0.0 and `@ska-telescope/ska-login-page` 2.0.0, removing the deprecated `@ska-telescope/ska-javascript-components`; adapted to MSAL 5, and declared `@azure/msal-browser` and `@azure/msal-react` as direct dependencies (BTN-3551)
* Changed: Upgraded Vitest to 5, Cypress to 16, i18next to 26 (with react-i18next 17), react-pdf to 11, zod to 4, react-router to 8 (replacing `react-router-dom`) and `@testing-library/jest-dom` to 7; removed unused dependencies, including the Cucumber and Xray tooling (BTN-3551)
* CI: Run the JS lint, test, audit, e2e and typecheck jobs on `ska-build-node-ubuntu26:1.0.2`, which provides yarn 4 (BTN-3551)
* Bugfix: LaTeX in proposal titles is now rendered by an in-app KaTeX component that escapes the surrounding text, replacing `react-latex-next`, which inserted it as unescaped HTML (BTN-3551)
* Changed: Replaced MUI system props, deprecated `*Props` props and `Grid` column direction with `sx` and `slotProps`, in preparation for MUI 9 (BTN-3551)
* Changed: Enabled `eslint-plugin-react-hooks`; rules with existing violations report as warnings (BTN-3551)
* Changed: Upgraded ESLint to 10, replacing the unmaintained `eslint-plugin-react` with `@eslint-react/eslint-plugin`, and fixed the newly reported issues: nested component definitions, refs and state naming, unused state, array index keys and an uncleared timeout (BTN-3551)
* Changed: Removed `lodash` and `moment` (BTN-3551)
* Changed: Upgraded KaTeX to 0.19 and replaced `vite-tsconfig-paths` with Vite's built-in tsconfig paths support, clearing `yarn npm audit` findings (BTN-3551)
* CI Test Only: Adapted the Cypress tests to Cypress 16 (`cy.env()`/`Cypress.expose()` in place of the removed `Cypress.env()`), run e2e tests in Chrome when it is installed, and restored the `junit-report-merger` dependency used to merge e2e reports (BTN-3551)
* CI Test Only: Remove temp E2E overrides and increase Cypress timeouts for long-running calls 
* Bugfix: Ensure that if no polarisations are selected this is reflected in breadcrumbs
* Remove references to USE_LOCAL_DATA
* Tidyup of end to end cypresss tests - temporarily skip tests requiring user portal flow  until portal is developed
* Bugfix: Allow user to deselect all polarisations on Data Product page
* Bugfix: disable ability of scroll wheel to update number values 
* Bugfix: sensitivity calculator results now treat Briggs weighting with robust = 2 like the non-Gaussian beam case, while uniform weighting remains unaffected
* Bugfix: align PST bit-depth defaults with BTN-3489 by setting flow-through and detected-filterbank defaults to 8
* Bugfix: fix new mode name as 'continuum-spectral'. It now has a default of 4000 output channels
* Bugfix: central frequency step now goes from even channel to next even channel
* Changed: updated documentation for some methods
* Added: New observing mode for continuum and spectral observing
* Added: Support for Solar System Objects
* Bugfix: prevent 401 errors, wait until successful login before requesting observatory data
* Updated: to 16.1 version of oso-services
* Bugfix: spacer added to bottom of page to prevent page content overlapping bottom banner
* Refactoring of the spectral line frequency setup on the Observation page
* Bugfix: fix for proposal cloning scenarios which were throwing errors
* Updated: to use the new /coordinate endpoint response
* Added: Support for Galactic targets
* Bugfix: 'Channels Out' allowed 0 channels to be selected
* Bugfix: target table displays internal localisation IDs
* Changed: Split PDF selection into two modes: 'file selection' mode and 'uploaded PDF' mode, with file selection/drop
  disabled when a PDF has been uploaded, and preview/download/delete operations disabled when in file selection mode.
* Bugfix: clearing after a validation error should not remove an already uploaded PDF
* Bugfix: 'clear' button was not disabled after PDF upload
* Bugfix: filename was still displayed after deleting uploading PDF
* Bugfix: filename was still displayed after clearing file selection
* Bugfix: filename was still displayed for invalid PDFs
* Bugfix: no error message was displayed for invalid PDFs selected via file dialog
* Bugfix: no error message was displayed for invalid PDFs selected via drag-and-drop
* Bugfix: Fix target field validation and formatting
* Bugfix: If proposal is not properly loaded due to browser refresh - prompt user to reload manually (may need a better fix later)
* Bugfix: Fix Invalid Frequency Warning not highligted on breadcrumbs
* Bugfix: Changing summary should not trigger reset of project
* Added: cap integration time input at 4 hrs
* Bugfix: Fix Clone Proposal to make a copy of the data from the original proposal and revalidate correctly after cloning
* Bugfix: fix displayed units for bandwidth and Frequency on the Data Product Page
* Bugfix: Fix population of `bandwidth` between Observation and Data Product page
* Added: SonarQube for static analysis of code quality
* Changed: Full and Short name in SV Tool header are now full="Science Verification Idea Submission Tool" or short="SV Idea Submission Tool". (Rather than Submission Tool and ST)
* Added: New text `Submission ID:` before the SV idea UID in the footer.
* Removed: The `Cycle Selection` information box from the Details Page.
* Changed: upgrade to oso-services v14.4.1
* Fixed: RA and Dec validation rules now allow trailing whitespace.
* Changed: Acceptable proposal/idea title length reduced to 20 words.
* Changed: Title and summary fields will allow user to add text longer than the word limit but the pages won't pass
  validation until the word limit is respected.
* Added: Science Justification PDF upload now validates file size and page count; files exceeding 100 MB or 4 pages are rejected with an inline error.
* Fixed: The incorrect validation error which reported that a declination with seconds >= 59 was out of range.
* Changed: Moved the `Cycle closes` countdown timer from the Footer to the Header.
* Added: Countdown timer will show days, hours, mins until the last 5 minutes then will show minutes, seconds.
* Removed: An alert banner from the calibrator page has been removed
* Changed: Cycle open/close date times are presented with user's timezone.
* Added: New "register /login" text box to Landing page.
* Changed: The style and formatting of the Sensitivity Calculator text box on the landing page.
* Added: A new 'underTest' warning bar to the Landing Page for use on the Submission Tool during productionisation.
* Removed: The NOT LOGGED IN, NO SUBMISSION AVAILABLE info message.
  validation until the word limit is respected.
* Fixed: The incorrect validation error which reported that a declination with seconds >= 59 was out of range.
* Fixed: Non-numeric input in Radial Velocity field does not produce a validation error.
* Fixed: Missing plot on observation page is now present.
* Added: Matomo analytics script to collect usage statistics.
* Added: Support for Indigo as login provider with ?use_indigo=true query parameter.
* Changed: Data Product Description text is black rather than grey on the Observatory Data Product page.
* Changed: Made the Observations panel have the same title and border as other panels on the Observatory Data Product page.
* Removed: Drop hardcoded mock observation cycles from Submission Tool cycle selector.
* Changed: Robust parameter can be set to any floating point value in the range [-2, 2]
* Bugfix: Updated duration now used in sensitivity calculations on page change
* Fixed: Submission table column widths adapt to content
* Fixed: Long titles hidden with ellipsis and wrap across multiple lines for small viewers
* Fixed: Title LaTeX is now rendered before truncation in proposal validation/confirmation display, preventing raw LaTeX syntax from being shown
* Changed: Title LaTeX is now rendered in the proposal submissions table
* Added: Sensitivity Calculator button to the header of the tool.
* Fixed: Fixed breadcrumb auto validation
* Changed: More permissive TextField schema for robust and integration time fields allows users to backspace to clear the field and type out-of-range values
* Changed: Robust and integration time field validation errors propagated to breadcrumbs and gate SensCalc API calls
* Changed: Debounce SensCalc API calls
* Changed: Default image weighting is now Briggs with robust=0 for continuum, spectral and continuum-spectral data products (was uniform)
* Changed: PST detected filterbank data product fields use SteppedNumberField and QuantityField components
* Changed: Data product image size, pixel size, channels out, time averaging and frequency averaging fields use SteppedNumberField and QuantityField components
* Added: Use of `Get /calibrators` to fetch likely calibration strategy for a given telescope, target and integration time
* Changed: upgrade to oso-services v16.3.0

10.1.0
----------
* Changed: upgrade to oso-services v13.2.0
* Added : Use of `GET prsls/osd/cycles` to fetch multiple cycles from OSD instead of a unique cycle
* Changed: Unit & e2e tests improvements
* Changed: Documentations updates to reflect both SV and Proposal flows
* Fixed: bug when fetching spectral sensitivity calculator results for proposal flow

10.0.0
----------
* Added: Generate default linked observation, data product & calibration on observation mode change for SV flow
* Added: Cycle policies from the OSD are used for max  number of targets, observations & data products
* Added: Linking page for proposal flow links a data product/observation combination to a target
* Added: Calibration strategy for proposal flow
* Added: Updated the library code and implemented accessibility for colors
* [BREAKING] Changed: oso-services v12.1.0
* [BREAKING] Changed: oda-umbrella v15.2.0 and PDM v27.0.0
* Changed: Number of stations, SubArrays, & observation modes are obtained from the OSD Data
* Changed: Validation data such as allowed bandwidth and frequency is coming fom the OSD Data
* Changed: Updated to latest dependencies and libraries
* Changed: Updated more components to make use of the accessible coloring
* Changed: Improve error handling of sensitivity calculator requests
* Changed: [BREAKING] changes to data products fields
* Changed: Use appropriate defaults values for each new data product type for SV & proposal flow
* Changed: Updates to observation entry page for proposal flow
* Changed: Data Product validation for each variation
* Changed: Data product is bound to an observation
* Removed: PST beam on target page
* Fixed: Navigation and status array for proposal flow
* Fixed: grouping for proposal flow
* Changed: Update documentation and README
* Changed: Added new e2e testing for SV and Proposal Flow

9.0.0
----------
* Changed: Restrict user navigation until proposal has been created
* Changed: Added variable to allow for Science Idea / Proposal determination
* [BREAKING]: Changed: PDM changes implemented and added to types and mappings
* [BREAKING]: Added linking page to proposal and migrated linking of targets and observations to this page
* Changed: Implemented the isSV function so that specific SV flow thru the application can be realized.
* Fixed: use of REACT_APP_USE_LOCAL_DATA for local development
* Changed: to show notification when there is an senscalc error after mapping target-observation
* Changed: Added validation to target fields
* Added: Calibration page content
* Changed: use ska base images `ska-build-node` and `ska-webserver`
* Changed: Updated ordering of pages
* Changed: Data Products are no longer bound to a observation/target combination
* Changed: Actions moved to the left for DataGrids and tables where applicable
* Changed: Observation and Data Products pages not accessible until there is an Observing Mode ( For MOCK CALL )
* Changed: DataGrid for the Data Products replaced with a table so can be extended at a later date
* Changed: Display of validation statuses no longer suppressed until you visit the page upon creation of a SV / Proposal
* Changed: oso-services v10.0.2
* Changed: Help text display moved to a slider
* Changed: oda to 14.0.4
* [BREAKING]: Changed: observation and data product pages fields, display and update mappings
* Added: PST mode to observation
* Changed: Update the observation pages so that the addition can be inline if there is a maximum of 1 observation allowed
* Added: Generate default observation, data product, calibration strategy and sensitivity calculations on target creation
* Added: ThemeProvider for extending Accessibility options

8.0.0
----------
* Changed: Display of Add target tab on target page
* Changed: Panel Maintenance to Panel Management.
* Added: Pulsar timing beam functionality when creating/editing a target
* Adds PMT to User Guide structure.
* Added: Calibration page
* [BREAKING]: Changed: OSO-services : v8.0.0
* [BREAKING]: Changed: ODA : v12.0.1
* Changed: Amended Panel Management so that reviewers will be shown once for each review type they are capable of performing
* Changed: Restricted title and abstract fields, disabling the entry of more than the max word count
* Changed: Cypress version to 15.5.0
* Changed: Fixed help panel display on observation page

7.0.0
----------
* Fixed: bug preventing entering values < 1 in the integration time field
* Changed: Non logged in users have restricted use of the PHT to target and observation pages.
* Removed: E2E tests related to functionality which is no longer required.
* Fixed: Inaccurate validation message shown after pairing a valid target–observation following an invalid one
* Fixed: Display of Non-Gaussian Sensitivity Calculator results
* Changed: OSD is retrieval
* Changed: Final review decision capture
* Added: User targeted e2e testing
* Changed: PDF Viewer now responds to light / dark mode
* Changed: Retrieval of OSD information now possible via utilities
* Changed: Notifications moved into the standard footer
* Added: Cycle dates to Landing and General pages
* Changed: OSD constant data is combined with OSD API data into one accessor
* Changed: Reduced direct usage of OSD constant data
* Added: Cycle conformation when adding a submission
* Changed : Code added to switch text depending upon Cycle description
* Removed : Member search tab
* Changed: Member search functionality combined with member entry
* Fixed: Handling of post proposal response since response changed from id to full proposal
* Added: PI automatically retrieved from Proposal after creation following services updates
* Fixed: fixed permission groups
* Fixed: get proposal mapping handles incomplete proposal
* Changed: Use the real endpoint for getUserByEmail instead of mocked data
* Added: type InvestigatorMSGraph
* Removed: use of panel in review list page
* Removed: use of panel in decision list page
* Removed: metadata not sent to backend anymore
* [BREAKING]: Changed: OSO-services : v7.0.0
* Changed: ODA updated to v.11.8.0
* Changed: Admin can view decision list and review list pages
* Changed: Sensitivity Calculator updated to v11.3.0

5.1.0
----------
* Added: Conflict declarations for Scientific reviews
* Changed: oso-services v5.0.0
* Changed: Allow "?" character in proposals titles
* Changed: Updated usage of DefaultUser in endpoints where possible
* Changed: Some screens made more resilient
* Changed: Status added to the proposals on the Panel Maintenance
* Removed: Old code related to conflicts

5.0.0
-----
* [BREAKING] Changed  : oso-services v4.0.2

4.0.0

-------
* [BREAKING] Security : Added AAA across all oso-services
* [BREAKING] Changed  : oso-services v3.1.1
* Added : getUserByEmail service using a mock user
* Changed : rename frontend type "TeamMember" into "Investigator" for consistency
* Changed : rename frontend property of proposal "team" into "investigators" for consistency
* Added : implement search user functionality on team page using mocked getUserByEmail service
* Added : Application calls endpoint to check and add panels for reviews if needed
* Changed : Landing page now using endpoint that limits so only the users own proposals can be seen
* Removed : Ability to have a mocked logged in user

3.1.0

-------
* Updated layout of tables in Overview Page
* Changed target types and mappings to use ADR-63 format
* Changed science and technical reviews to have distinct fields

3.0.0

-------

* [BREAKING] Changed build system from Webpack to Vite
* Changed backend from PHT-Services to OSO-services
* Added a mocked connected user
* Added a navigation menu
* Added an Overview page
* Added a Panel Maintenance page
* Added a Proposal Review page
* Added a Panel Decision page
* Various improvements for to the CI/CD pipeline
* Changed Sensitivity Calculator backend to V11.2.2
* Changed Band 5a to pass mid_band_5a
* Changed Band 5b to pass mid_band_5b
* Added new OSD endpoint to retrieve observatory data
* Changed existing constants to use osd data where available
* Changed to oso-services v2.0.0

2.0.0

-------

* [BREAKING] Changed backend from PHT Services to OSO Services 1.1.0
* Changed ODA version from 6.3.1 to 8.0.2
* [BREAKING] Changed Sensitivity Calculator backend to V11.2.0

1.0.4

-------

   * Fixed
      * Landing page
         - Removed extra 'the' from the sentence


1.0.3

-------

   * Changed
      * Title page
         - Option for LTP removed when KSP selected
      * General page
         - Cycle was not being displayed when the proposal is first created
      * Utilities
         - document URL changed to make use of the version of the application

1.0.2

-------

   * Reworked as previous patch failed to deploy

1.0.1

-------

   * Added:

      * All Pages
         - Responsiveness
      * Target page
         - Validation on name field in Add target, remove ability to add duplicate targets

   * Changed:

      * Observation page
         - Default value for 'num of stations' for a low observation, array = AA4, set to 512
         - All MID Bands, subarray AA2, Observation type Zoom is disabled


1.0.0

-------

   * Added:

      * Observation page
         - Added Continuum and Zoom Bandwidth validation for Mid and Low

      * Utilities
         - Validation also checks and reports the status of each page.

   * Updated:

      * API mappings:
         - Updated PHT services version 2.4.0 to use ODA 6.2.1 to use PDM 16.0.1
         - Updated `mailto` mappings accordingly for PDM changes
      * Landing page
         - Time added to last update column
      * Team Page
         - Used SKAO email service so members can receive email through the tool.
      * General Page
         - Changed order of Science Category and Abstract fields
      * Observation Page
         - Updated ``continuumIntegrationTime`` , ``continuumSynthBeamSize``, ``spectralIntegrationTime``, ``spectralSynthBeamSize`` to use the quantity with value and unit pair from the PDM.
      * Utilities
         - Change the notifications so that the icons stay to the left of any text
         - Changed the Error status to show an exclamation mark as opposed to a cross.
      * User Guide
         - Updated all the pages of the user guide based on feedback from SciOps

   * Fixed:

      * Target page
         - Fixed issue where navigation thru the target entry would cause the entire page to re-render
      * Observation
         - Fixed Sensitivity Calculator results for Mid AA05 observations


0.5.1

---

* Observation page
  - Fixed Sensitivity Calculator results for LOW AA05 observations
* Banner
  - Removed validation disabled check

0.5.0

---

* Utilities
  - Close icon added to Warning/Error notifications, timer removed
  - Close icon added to Success/Info notifications, timer still in place
  - Validation failure changed to a modal containing list of all errors
  - Added presentation utility for the error results returned by the SensCalc API
* Validation button
  - Now disabled until all pages have an OK status
  - When disabled, the tooltip indicates the reasoning why the button is disabled
* Target Page
  - Increased padding around contents
* Observation page
  - Updated observation button set to primary color if there are no observations on the proposal
  - Updated so that previously saved values are not reset to default values upon editing the Observation set
  - Ability to override the initial ID provided to a new Observation Set
* Observation Entry
  - Updated the Group Observation field into it's own component
  - Removed the need for the Add Group Button by hooking it directly to the dropdown values
  - User is able to add their own group name
  - centralFrequency is no longer reset to a default value when the observing band or subarray are altered

---

0.4.2

---

* Team Page:
   - Removed mailto implementation on the Team Member invitation button and replaced with functionality utilizing /send-email endpoint
* Types:
   - Added new model EmailInviteBackend to support new endpoint /send-email
* Sensitivity Calculations
   - Updated mappings
   - Updated display variations
   - Send a 2dn get Calculate request for supplied sensitivity case
   - Use get Weighting results to send thermal sensitivity for integration time calculations
   - Update mock requests
   - Update responses types
   - Correct robustness issue sent in request
* Observation page:
 - Fix effective resolution not updating on Spectral Averaging changes
 - Fix Spectral Resolution not updating on bandwidth changes for Zoom modes
* Testing
   - Renamed all component test files to conform to new standards
   - Added standard functions to help simplify testing process
* Responsiveness
   - Pages are now starting to be enhanced so that tablets can correctly display the application
* Codebase
   - Consolidation of folder structure
   - Code being reviewed and split to better conform to DRY

---

0.4.1

---

* API mappings:
   - Updated PHT services version 2.2.0 to use refactored validate endpoint
* Target Page:
   - Disabled galactic coordinate
* Observation page:
   - Updated sensitivity calculator results modal and results
* Testing:
   - Added BDD tests

0.4.0

---

* API mappings:
   - Updated models to follow changes in the PHT services version 2.1.0
      - Removed metadata section for PUT and POST mapping as handled by ODA
      - Mapping to/from API for the SDP Data Products
      - Updated getProposalList mapping to new backend proposal format
      - Move front-end to backend mapping into putProposal and postProposal
      - Update postProposal mapping
      - PutProposal mapping
      - GetProposal mapping
      - Update proposal frontend types
   - Move putProposal mapping into a separate service to be used for save and validation
   - Update proposal Backend types and Mocks
   - Upgrade to version 5.2.0 of SKA-DB-ODA
   - Update pages accordingly for breaking changes
* Migrations:
   - Added the active proposal ID into the bottom-right of the footer for reference
   - Migrated Image Weighting labels to the PHT.json file
   - Migrated Proposal Type labels and descriptions to the PHT.json file
   - Migrated Proposal Attribute labels and descriptions to the PHT.json file
   - Migrate page validations into separate utility
* Duplicates:
   - BUG: Display only most recent proposal for duplicates in ProposalList
* Sensitivity Calculation results:
   - Correct Sensitivity Calculator Results for Confusion Noise, Total Sensitivity,
   - Weighted Sensitivity, Beam Size, LOW SBS and MID SBS Zoom
   - Fix observing band not being retrieved in mapping after update
   - Update SensCalc display results to display sensitivity or integration time
   - Added units to data in Observation SensCalc results modal
   - Removed units from SensCalc multiple display modal
   - Extended width of SensCalc Multiple display modal
   - Change some parameter names sent to Get Calculate endpoints to match new names used by endpoint
   - Use non rounded value for Low Zoom bandwidth in mapping for Sensitivity Calculator endpoints
* Science And Technical Page
   - Added Delete PDF button
   - Fix download pdf filename
* Data Product pages:
   - Added 'under development notes to the Add Data Product & SRC Net pages"
   - Updated SDP Page to only accept observations with passing SensCalc results
   - Updated structure of the DataProduct to cater for value/unit pairs
* Team Page:
   - Added mailto to the Team Member invitation button
* Observation page:
   - Ability to Edit an Observation
   - Upgraded Observation page so it can support multiple target/observation combinations
   - Edit proposal forces all linked target/observations to be re-calculated
   - Updated the default proposal for use with Add Proposal
   - Updated spectral resolution and effective resolution according to bandwidth, array selection and tapering values for Zoom modes
   - Fixed continuum bandwidth 300 MHz with AA4 subarray shows Value outside allowed range warning when it should be correct
   - Make use of default continuum bandwidths for each array for Low
   - Tapering field should not be available on Low.
   - Weather field should not be available for Low, only Mid
   - Supplied Sensitivity should not be available for Low, only Mid
   - Supplied Units for Low should only be H
   - Updated default Integration Time value for Low to 1
   - Updated SensCalc mapping & display ( Zoom & Continuum )
   - Image Size forced to be +ve
   - Migrated Image Weighting to a separate component with testing coverage of 100%
   - Updated the Observation selection to remove duplicates and update fields correctly when selected
   - Corrected SensCalc loading issue
   - Updated display of the SensCalc for Observations
   - Observation updates in regards to MID Telescope
   - Addition of robust to the mappings
* Target Page:
   - Added the ability to Edit a target
   - Update target list on target page to show Redshift & Velocity
* Screen Auto-resizing:
   - Started to check screen resizing ( landing page and page banner so far ).
   - Standard height of the InfoCard
* Testing:
   - Add e2e Testing into the CI/CD Pipeline
   - added user journeys
* Validation:
   - Implement validation from of proposal with validate endpoint

0.3.1

---

* Changelog implemented
* Release version docs available

0.3.0

---

* Landing page:
   - Refined the action icons
   - Added proposal category to table

* Title Page:
   - Proposal sub-types is now optionally and users can choose multiple sub-types,
   - Users can use latex syntax and preview.

* Science and Technical justification pages:
   - Users can upload and download pdf

* Target page:
   - Users can select between galactic and equatorial coordinates systems and this now affects the table and target input
   - Resolve button now updates the velocity and redshift

* Observation page:
   - Observation set is now linked to the sensitivity calculator when linked to target(s)
   - Users can add observation sets to group
   - Syntax validation added to more fields

* SDP data page:
   - User can add data products for a given observation set
   - SDP data page now linked with observation page to pre-populate observation sets

* User Guide:
   - Updates based on changes
   - Field guided help ongoing

* SRC Net page:
   - Automatically valid as nothing is there
