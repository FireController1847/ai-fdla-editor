<!-- If you are an AI coding agent working in this repository, start with [`AGENTS.md`](https://github.com/FireController1847/ai-fdla-editor/blob/main/AGENTS.md). -->

<p align="center">
  <img src="src/assets/app-icon.webp" alt="FDLA Editor" width="104">
</p>

<h1 align="center">FDLA Editor</h1>

<p align="center">
  A browser-based collection of interactive tools for exploring formal languages, automata, and the theory of computation.
</p>

<p align="center">
  <a href="https://github.com/FireController1847/ai-fdla-editor/commits/main">
    <img alt="Commits this month" src="https://img.shields.io/github/commit-activity/m/FireController1847/ai-fdla-editor?style=for-the-badge">
  </a>
  <a href="https://github.com/FireController1847/ai-fdla-editor/actions/workflows/verify-build.yml">
    <img alt="Verify Build status" src="https://img.shields.io/github/actions/workflow/status/FireController1847/ai-fdla-editor/verify-build.yml?branch=main&amp;style=for-the-badge">
  </a>
  <a href="https://github.com/FireController1847/ai-fdla-editor/commits/main">
    <img alt="Last commit" src="https://img.shields.io/github/last-commit/FireController1847/ai-fdla-editor?style=for-the-badge">
  </a>
  <a href="LICENSE">
    <img alt="Apache 2.0 license" src="https://img.shields.io/github/license/FireController1847/ai-fdla-editor?style=for-the-badge">
  </a>
</p>

## AI development disclosure

> [!IMPORTANT]
> **FDLA Editor is intentionally developed as an AI-generated learning project.** The project owner directs the product, requirements, priorities, and feedback; AI coding agents — primarily OpenAI Codex — create and revise much of the implementation and repository content in response.

This repository does not follow a conventional workflow where most changes are hand-written and maintained through manual pull requests. Development is generally directed in natural language, carried out by AI agents, reviewed through the resulting behavior and diffs, and iterated from there.

That distinction matters when reading the codebase:

- AI-generated code should not be assumed to have received independent line-by-line human review.
- A commit or pull request may represent an agent's implementation of a human-directed change rather than a hand-authored patch.
- Bug reports, ideas, and feedback are useful even when the eventual implementation is performed by an AI agent.
- [`AGENTS.md`](AGENTS.md) contains instructions for coding agents. This README is the human-facing project overview and is not an agent scratchpad, QA log, or task-memory file.

## What is FDLA Editor?

FDLA Editor is a lightweight learning project built around the ideas taught in formal languages and algorithms. It brings different mathematical models of computation into one browser workspace, with the goal of making it easier to experiment with them and understand how they relate to one another.

Rather than treating every model as the same kind of editor, each application has its own workspace and independent version. The tabs follow the progression from regular languages through context-free languages to general computation.

The Regular Expression, Finite Automata, Transition Graph, Context-Free Grammar, Pushdown Automata and Post Machine applications are available as initial working editors. Turing Machine remains a starter workspace. The table below describes the current editors and what the remaining applications are intended to support as development progresses.

| Application | What it is for |
| --- | --- |
| **Regular Expression** | Build alphabet-aware regular expressions with a course notation palette, syntax validation, a selectable expression tree, whole-word membership testing, and bounded language previews. |
| **Finite Automata** | Construct deterministic finite-state machines visually on a dotted snap grid, preview transition tables, validate completeness, and trace input strings. |
| **Transition Graph** | Visually construct nondeterministic transition graphs with multiple start states, word-labeled and null transitions, and test input membership with accepting-path traces. |
| **Context-Free Grammar** | Edit vertical production rules, infer symbols, test word membership and select leftmost derivations with parse-tree previews. |
| **Pushdown Automata** | Construct instruction-based PDA, DPDA and two-stack PDA graphs, test words and inspect tape/stack traces. |
| **Post Machine** | Construct deterministic queue-based READ and ADD graphs and inspect the store trace. |
| **Turing Machine** | Explore tape-based computation, state transitions, and the limits of what machines can decide. |

The header displays the active application's name and version beside the FDLA Editor title. The site remembers the most recently selected application tab in local browser storage when available. The header's Theme button opens a settings dialog with Follow system and explicit light/dark options. System follows the operating system automatically; explicit choices are saved locally and restored when you return. The interface uses Fluent 2 Web Components and a shared visual language so the applications feel related while leaving room for their different interaction models.

## Try it

The project is set up for manual publication through GitHub Pages:

**[Open FDLA Editor →](https://firecontroller1847.github.io/ai-fdla-editor/)**

The link becomes available once the first successful deployment is published. GitHub Pages is deployed manually, so the published site may occasionally lag behind the latest commit on `main`.

To run the current source locally, install Node.js 24 or newer and run:

```powershell
npm ci
npm start
```

Then open <http://127.0.0.1:3000>.

The webpack development server rebuilds and reloads the page as source files change. Vue and Fluent UI are bundled locally, and no backend is required. Installing dependencies requires network access.

To create a production build:

```powershell
npm run build
```

The build checks TypeScript and writes the static site to `dist/`. Run `npm run typecheck` for type checking alone.

GitHub Actions verifies the build automatically on every push. To publish a new snapshot, select **GitHub Actions** as the source under the repository's Pages settings, then run the [Deploy to GitHub Pages workflow](https://github.com/FireController1847/ai-fdla-editor/actions/workflows/deploy-pages.yml) manually. Generated files do not need to be committed, and no separate deployment branch is needed.

## Workspace data

The FA and TG editors autosave their current graphs through the shared local IndexedDB storage layer, and support versioned JSON Save/Load. Other editors remain in memory; theme and navigation preferences remain in browser local storage. See [workspace data](docs/workspace-data.md) for the storage API and recovery conventions.

## Project shape

FDLA Editor deliberately keeps its runtime simple:

- Vue 3 and Fluent UI Web Components are installed through npm and bundled with webpack.
- Source uses strict TypeScript ES modules and Vue render functions. No single-file component compilation is required.
- `webpack.config.mts` owns both the live-reloading development server and the production build.
- Each application lives under `src/features`, with shared components under `src/components`, shared infrastructure under `src/core`, and application composition under `src/app`.
- Each application has an independent version and matching changelog under `public/changelogs`.

For details on how individual application releases are managed, see [application versioning](docs/app-versions.md).

If you are an AI coding agent working in this repository, start with [`AGENTS.md`](AGENTS.md).

## License

FDLA Editor is licensed under the [Apache License 2.0](LICENSE).
