# Bundle Optimization Plan

## Verdict

Yes, the best first approach is:

1. Add route-level lazy loading for heavyweight screens
2. Re-measure the bundle
3. Only if the interview route chunk is still too large, lazy-load Monaco inside `InterviewScreen`
4. Add manual Vite chunking only if route splitting plus Monaco splitting is still insufficient

This is the highest-leverage and lowest-complexity path for the current codebase.

## Why This Is The Best First Move

The current app eagerly imports every screen from `src/App.tsx`, including `InterviewScreen`, which pulls in:

- `@monaco-editor/react`
- the Live API client stack in `src/services/live.ts`
- the legacy voice path in `src/services/gemini.ts`

That means the home page and setup flow pay for interview-only code up front.

Route-level lazy loading is the best first step because it:

- immediately removes interview-only code from the initial bundle
- requires minimal code changes
- preserves existing behavior
- avoids premature Vite chunk micromanagement

Manual chunk rules are not the best starting point because they increase bundler complexity and maintenance overhead before we know whether simple lazy loading already solves the problem.

Splitting Monaco is also a good move, but it should come after route-level splitting, because once `InterviewScreen` is already lazy, Monaco only affects the interview route chunk rather than the whole app.

## Current Evidence

- `src/App.tsx` imports all screens eagerly
- `vite.config.ts` has no chunking strategy
- the latest production build reports a large main JS bundle (`~1.13 MB` minified)

## Implementation Order

### Phase 1: Route-level lazy loading

Update `src/App.tsx` to use `React.lazy` and `Suspense` for:

- `SetupScreen`
- `PreInterviewScreen`
- `InterviewScreen`
- `FeedbackScreen`

`HomeScreen` can remain eager since it is the landing page.

Expected outcome:

- smaller initial bundle for `/`
- interview-only code moved out of the main entry chunk

### Phase 2: Measure again

Run `npm run build` and compare:

- main entry chunk size
- size of the interview route chunk

If the main bundle drops substantially and the interview route chunk is acceptable, stop here.

### Phase 3: Lazy-load Monaco inside `InterviewScreen`

If the interview route chunk is still too large:

- lazy-load the editor wrapper or the `@monaco-editor/react` import
- render a simple loading placeholder while the editor chunk loads

Expected outcome:

- faster route transition into the interview screen
- Monaco isolated from the rest of the interview UI

### Phase 4: Add manual chunking only if still needed

If route splitting plus Monaco splitting still leaves poor chunking behavior, update `vite.config.ts` with `manualChunks` for:

- React/vendor packages
- Monaco
- Gemini/Live client code

This should be the last step, not the first.

## Non-Goals

- No migration to another bundler
- No Monaco replacement
- No code-level micro-optimizations before route/code splitting

## Acceptance Criteria

- The initial JS loaded for `/` is materially smaller than the current build
- `InterviewScreen` code is not included in the main entry chunk
- The app still behaves identically from the user’s perspective
- `npm run build` passes after each phase

## Concrete Recommendation

Implement Phase 1 first.

Do not start with manual chunk rules.
Do not split Monaco first.

For this repo, lazy routes are the right first optimization because the biggest problem is eager loading of interview-only code from `App.tsx`.
