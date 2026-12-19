# CM-1F — Phase 4 Evaluation, Reporting & Completion

## Completed in this workstream

- Institution Admin Reports & Exports screen added at `/institution/reports`.
- Institution-scoped placement, compliance, and evaluation CSV exports exposed.
- Evaluation report added with company rubric normalization and equal 50/50 company/academic weighting.
- Final score is reported only when both sides of the weighted calculation are available.
- Institution isolation coverage verifies that evaluation exports do not expose another institution's students or registration numbers.
- Roadmap updated to mark institution-level exports complete.

## Verification

- Full Laravel suite: **187 passed, 4 skipped, 744 assertions**.
- Cross-institution isolation test: **6 passed, 28 assertions**.
- Frontend suite: **30 passed**.
- Production frontend build: **passed**.
- Live Institution Admin browser check: dashboard, Reports & Exports, weighted evaluation table, compliance summary, and three CSV export links loaded successfully.
- Live browser console: no errors or warnings during the report flow.

## Remaining acceptance work

The next gate is CM-1F end-to-end acceptance across every role, including invitation email delivery, real 2FA transitions, responsive/mobile checks, and production-like deployment configuration.
