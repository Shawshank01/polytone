# Polytone development

Use Node.js and pnpm. Run these commands from the repository root.

```sh
pnpm install --frozen-lockfile
pnpm run check
pnpm test
```

- `pnpm run check` runs strict TypeScript checks.
- `pnpm run build` checks types and runs `build.mjs`. esbuild bundles the modules and CSS into a standalone browser userscript.
- `pnpm test` rebuilds the userscript and runs the Node.js tests with mock storage and API responses.

## Source layout

- `src/polytone.user.ts` contains the userscript metadata and initializes each document.
- `src/session.ts` owns per-document state. `src/frames.ts` discovers embedded documents.
- `src/config.ts`, `src/storage.ts` and `src/prompt.ts` define preferences, persistence and prompt construction.
- `src/providers/` contains the provider registry, HTTP transport and API adapters. Gemini and Vertex share the Google adapter.
- `src/editors/`, `src/events.ts` and `src/rewrite.ts` handle focus, keyboard shortcuts, draft replacement and undo.
- `src/ui/` contains the shadow DOM view, toolbar positioning, menus, settings and CSS.
- `src/integrations/` contains site-specific behavior, including the Financial Times comment fallback.
- `src/userscript.d.ts` declares userscript manager APIs.

## Distribution

Edit the source files. The root `polytone.user.js` is generated. Bump `@version` in the entry point for a release, run `pnpm test` and commit the regenerated file with the source changes. Keep the metadata at the start of the bundle and preserve the root filename so existing install and update URLs work.
