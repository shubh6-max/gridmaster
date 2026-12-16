# Changelog

## 0.3.0

- Cancel stale edit and clipboard writes when their target or grid state changes; notify consumers through the optional `onOperationCanceled` callback.
- Prevent an older pending paste or cut from applying after a newer clipboard operation starts in the same grid.
- Fix emitted TypeScript declarations that referenced CSS files absent from the package.
- Add React 18 and 19 packed-consumer checks for JavaScript modules, types, CSS and server rendering.
- Add feature-lab scenarios for cancellation feedback and clipboard safety.

**Compatibility:** Cancellation can discard pending work when inputs change. Stable row IDs are recommended; index-only identity cannot detect every replacement. Browser clipboard writes may already have completed when a cut is canceled. Review application handling of `onOperationCanceled` if users need feedback.

