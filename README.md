# FDLA Editor

A browser-based formal languages and automata editor. The seven independently versioned applications currently provide empty workspaces.

## Development

Requires Node.js 24 or newer.

```powershell
npm install
npm start
```

Run `npm run typecheck` for strict TypeScript checking and `npm run build` for a production bundle in `dist/`.

The application uses Vue 3 render functions, Fluent 2 Web Components, and webpack. No backend is required.

## Structure

- `src/app/`: application entry and root component
- `src/features/`: per-application components, metadata, and registry
- `src/components/`: shared Vue components
- `public/changelogs/`: per-application release notes
- `src/core/`: shared application infrastructure
- `src/html/`: HTML template
- `src/styles/`: shared styles

See [application versioning](docs/app-versions.md) for the release policy.
