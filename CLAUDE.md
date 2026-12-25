# Working in this repository

- `packages/core` holds everything the ten systems share; `apps/<system>` holds only what is special to one. Before adding to an app, ask whether another system needs it too.
- A new system implements `System` (`packages/core/src/api.ts`) and `SystemUi` (`packages/ui/src/kit.tsx`). Copy the shape of `apps/curtains`: `src/system` (engine, input schema, methods, seed) and `src/ui`.
- The shared screens speak curtains by default. Give a system its own wording with `words` in its `SystemUi`, keyed by the shared English text, instead of editing the screens.
- Our own code, design, names and text. Do not copy code, logos, images or wording from the products we studied.
- Every screen works in Arabic (Levantine, right to left) and English. Use `t('عربي', 'English')` and logical CSS properties.

## Rules the code depends on

- Money is a whole number of the currency's smallest unit; lengths are whole millimetres. Convert only at the edges.
- The server prices every line. The browser never sends a price, except on a free line.
- A quote line stores its calculated price. Catalog changes never touch saved quotes; only an explicit reprice does.
- A sent version is never edited: a change opens a new version. An approved quote is locked.
- Cost and margin need the `costs` permission and must never reach a public method. `publicLines` and `withoutCosts` do this; extend them when adding a cost field. In a line's input, name a typed cost `cost` and the core hides it; hide other private fields with `System.publicInput`.
- Read records through `owned()` or `mine()` so that companies and salespeople see only their own.
- `run` in a method is synchronous and all-or-nothing. Methods that hash passwords use `slow()` and group writes with `store.atomic`.

## Checks

`npm test`, `npm run typecheck`, and open the changed screens in both languages and at phone width.
