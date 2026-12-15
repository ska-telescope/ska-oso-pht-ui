# ska-oso-pht-ui

## Comments

Names and signatures say what code does. A comment is for what they can't say:

- why it is done this way: an external constraint, a workaround, a backend quirk;
- something a reader would otherwise get wrong: precedence, ordering, units, side effects;
- a TODO, with what is blocking it.

Complex logic gets a comment explaining why, not one narrating each step.

Don't write comments that:

- paraphrase the name or signature. This includes doc comments on exported functions: write one
  only when it states a contract the types can't;
- describe history or the change being made ("moved from X", "as before"). That belongs in the
  commit message;
- act as section headers.

```ts
// Bad: restates the signature
/** Saves the panel, returning it as stored. */
export const updatePanel = (panel: Panel, cycleId: string): Promise<ApiResult<Panel>> => …

// Good: says what the signature can't
// The panel's own cycle takes precedence over cycleId
export const updatePanel = (panel: Panel, cycleId: string): Promise<ApiResult<Panel>> => …
```

## API calls

Calls to ska-oso-services go through `src/services/api`, following
`docs/src/developer/ApiLayer.rst`.

## Tests

Query elements the way a user finds them: `getByRole`, `getByLabelText`, `getByText`. Don't
use `getByTestId` or the other test id queries, and don't add `data-testid`/`testId` props to
make something testable.

## Checks

- `yarn run prettier:fix`, then `yarn lint` (not `yarn -s lint`, which fails on this Yarn
  version)
- `yarn typecheck`. It has existing errors, so don't add new ones.
- `npx vitest run --coverage.enabled=false`
