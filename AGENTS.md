# FDLA Editor maintenance rules

- Use Node.js 24+, strict TypeScript ES modules, Vue 3 render functions, and webpack.
- Use Fluent UI Web Components and shared Fluent design tokens for UI. Register components in `src/core/fluent.ts` as they are needed.
- Keep application startup in `src/app/`, shared infrastructure in `src/core/`, and shared styles in `src/styles/`.
- Keep strict typing enabled; validate external data from `unknown`.
- Use `npm start`, `npm run typecheck`, and `npm run build`. Do not commit generated `dist/` or `node_modules/`.
- Keep changes focused; do not add speculative features or test-only dependencies.
- Register applications in `src/features/feature-definitions.ts` and `src/features/feature-registry.ts`. Keep each app's implementation in its own feature directory, with shared components under `src/components/`.
- Follow `docs/app-versions.md`; update only affected app versions and their matching changelogs. Keep DPDA and 2PDA inside Pushdown Automata.

- Keep persistent workspace writes behind `src/app/data/data-api.ts`; validate feature payloads before saving or hydrating. Use `PopupDialog` and `useDialog` for shared dialog behavior. See `docs/workspace-data.md`.
