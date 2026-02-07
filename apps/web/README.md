# Trenching Web

Production-ready frontend skeleton built with React 18, Vite, TypeScript, and
Tailwind CSS. The structure is designed for large-scale SaaS applications with
clear separation of concerns, feature-based modules, and scalable DX.

## Architecture Highlights
- `src/app` bootstraps providers, routing, and global configuration.
- `src/features` owns vertical slices: API calls, hooks, UI, and types per feature.
- `src/components` contains reusable UI primitives and shared UX patterns.
- `src/lib` hosts shared infrastructure (Axios, env parsing, query client).
- `src/services` provides a thin API abstraction layer for feature modules.
- `src/store` holds cross-cutting state (auth) and token helpers.
- `src/pages` represents route-level views connected to layouts and features.

## Environment Configuration
Environment variables use Vite's `import.meta.env`. Copy `env.example` to `.env`
and adjust values per environment:

```
VITE_API_BASE_URL=http://localhost:3000
VITE_SITE_URL=http://localhost:5173
VITE_APP_ENV=development
VITE_APP_NAME=Trenching Web
```

## Key Decisions
- **TanStack Router** for type-safe route definitions, middleware, and code splitting.
- **React Query** for caching, mutations, and global error instrumentation.
- **Axios + Zod** to centralize API communication and validate user input.
- **React Hook Form** for performant, accessible forms.
- **SEO utilities** with `react-helmet-async` + JSON-LD helpers.

## Scripts
- `npm run dev` - start Vite dev server
- `npm run build` - production build
- `npm run lint` - ESLint
- `npm run format` - Prettier
- `npm run test` - Vitest in watch mode
- `npm run test:coverage` - coverage report

## Folder Structure
```
src/
  app/
  components/
  constants/
  features/
  hooks/
  layouts/
  lib/
  pages/
  services/
  store/
  styles/
  tests/
  types/
  utils/
```

