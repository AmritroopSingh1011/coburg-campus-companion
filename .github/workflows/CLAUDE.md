# Phase 6: CI/CD

GitHub Actions.

## Rules
- Start with one workflow, `ci.yml`, on push and pull request to `main`: `npm ci`, lint, type check, test, build for every workspace.
- Pin actions to a release tag, not a branch.
- Cache npm dependencies through `actions/setup-node` with `cache: npm`.
- Set least-privilege `permissions:` at the top (`contents: read` unless more is needed).
- Secrets only through GitHub Secrets (`${{ secrets.NAME }}`). Never print them.
- A failing step must fail the job. No `continue-on-error` to hide failures.
- Clear names for jobs and steps.
- Add a deployment workflow only once there is a deploy target, and ask me first.
