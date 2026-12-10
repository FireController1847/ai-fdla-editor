# Application versions

Each application has an independent semantic version stored in
`src/features/feature-definitions.ts`. The npm package version is separate.

- Major: incompatible changes to documented behavior or saved data.
- Minor: new backward-compatible capabilities.
- Patch: compatible fixes or app-specific presentation refinements.

Update only the affected app's version for user-visible changes. Shared
infrastructure and behavior-preserving refactors do not automatically bump
every app. Record each increment in `public/changelogs/<feature-id>.md`
with the newest release first. Changelogs are repository documentation for
now; a browser changelog viewer has not been implemented.

DPDA and 2PDA are variants within the Pushdown Automata application, not
independently versioned apps.
