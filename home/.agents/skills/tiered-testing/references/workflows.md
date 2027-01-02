# GitHub Actions workflow templates

Zero third-party actions: uses only `actions/checkout@v4` (where git history is needed) and the runner's built-in `gh` CLI with `GITHUB_TOKEN` on `$0` `ubuntu-latest`.

## 1. Weekly TTL pruner (`.github/workflows/prune-verify.yml`)

Skip this workflow when `TTL: 0` (ephemeral/gitignored mode).

**Repo setting required:** enable **Allow GitHub Actions to create and approve pull requests** under **Settings → Actions → General → Workflow permissions** so `GITHUB_TOKEN` can open the prune PR.

```yaml
name: Prune verify proofs

on:
  schedule:
    # Weekly on Monday at 07:00 UTC
    - cron: "0 7 * * 1"
  workflow_dispatch:

concurrency:
  group: prune-verify
  cancel-in-progress: true

permissions:
  contents: write
  pull-requests: write

env:
  TTL_DAYS: "30"
  VERIFY_DIR: "verify"
  PRUNE_BRANCH: "chore/prune-verify"

jobs:
  prune:
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0

      - name: Find and remove expired verify proofs
        id: prune
        shell: bash
        run: |
          set -euo pipefail
          if [ ! -d "$VERIFY_DIR" ]; then
            echo "expired=false" >> "$GITHUB_OUTPUT"
            exit 0
          fi

          cutoff_epoch="$(date -u -d "-${TTL_DAYS} days" +%s)"
          expired=()

          is_scaffolding() {
            local rel="$1"
            local base
            base="$(basename "$rel")"
            case "$rel" in
              .cargo/*|src/*) return 0 ;;
            esac
            case "$base" in
              README.md|Cargo.toml|Cargo.lock|package.json|tsconfig.json|pyproject.toml|.gitignore|.gitkeep|vitest.config.*|vite.config.*) return 0 ;;
              *) return 1 ;;
            esac
          }

          while IFS= read -r -d '' file; do
            rel="${file#"${VERIFY_DIR}"/}"
            if is_scaffolding "$rel"; then
              continue
            fi

            base="$(basename "$file")"
            file_date=""
            if [[ "$base" =~ ^([0-9]{4}-[0-9]{2}-[0-9]{2})- ]]; then
              candidate="${BASH_REMATCH[1]}"
              # Confirm candidate is a real calendar date (rejects e.g. 2027-02-31)
              if parsed="$(date -u -d "$candidate" +%Y-%m-%d 2>/dev/null)" && [ "$parsed" = "$candidate" ]; then
                file_date="$candidate"
              fi
            fi

            if [ -z "$file_date" ]; then
              file_date="$(git log -1 --format=%cs -- "$file")"
            fi

            if [ -z "$file_date" ]; then
              continue
            fi

            file_epoch="$(date -u -d "$file_date" +%s)"
            if [ "$file_epoch" -lt "$cutoff_epoch" ]; then
              expired+=("$file")
            fi
          done < <(git ls-files -z -- "$VERIFY_DIR")

          if [ "${#expired[@]}" -eq 0 ]; then
            echo "No verify files older than ${TTL_DAYS} days."
            echo "expired=false" >> "$GITHUB_OUTPUT"
            exit 0
          fi

          printf 'Expired (%d):\n' "${#expired[@]}"
          printf '  %s\n' "${expired[@]}"

          git config user.name "github-actions[bot]"
          git config user.email "41898282+github-actions[bot]@users.noreply.github.com"

          remote_exists=false
          if git ls-remote --exit-code --heads origin "$PRUNE_BRANCH" >/dev/null 2>&1; then
            remote_exists=true
            git fetch origin "refs/heads/${PRUNE_BRANCH}:refs/remotes/origin/${PRUNE_BRANCH}"
          fi

          git checkout -B "$PRUNE_BRANCH"
          git rm -- "${expired[@]}"
          git commit -m "chore(verify): prune proofs older than ${TTL_DAYS}d"

          if [ "$remote_exists" = true ]; then
            git push --force-with-lease origin "HEAD:refs/heads/${PRUNE_BRANCH}"
          else
            git push origin "HEAD:refs/heads/${PRUNE_BRANCH}"
          fi

          echo "expired=true" >> "$GITHUB_OUTPUT"
          echo "count=${#expired[@]}" >> "$GITHUB_OUTPUT"

      - name: Open prune PR if none is open
        if: steps.prune.outputs.expired == 'true'
        env:
          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}
          COUNT: ${{ steps.prune.outputs.count }}
        shell: bash
        run: |
          set -euo pipefail
          open_count="$(gh pr list --head "$PRUNE_BRANCH" --state open --json number --jq 'length')"
          if [ "$open_count" -gt 0 ]; then
            echo "Updated existing open PR on ${PRUNE_BRANCH}."
            exit 0
          fi

          gh pr create \
            --head "$PRUNE_BRANCH" \
            --title "chore(verify): prune proofs older than ${TTL_DAYS}d" \
            --body "Removes ${COUNT} expired verification proof(s) from \`${VERIFY_DIR}/\` older than ${TTL_DAYS} days. Full history remains available in \`git log -- ${VERIFY_DIR}/\`."
```

## 2. Production suite PR labeler (`.github/workflows/label-prod-suite.yml`)

Labels PRs that touch permanent production test suite paths (never `verify/`) with `prod-suite`, and removes the label if a later push reverts those edits. Customize `PROD_SUITE_REGEX` to match `docs/agents/testing.md`: use `.+\.test\.ts$` under directory roots (for example `infra/src/.+\.test\.ts$`) so nested test files match, and verify the regex against `find` output.

```yaml
name: Label prod-suite PRs

on:
  pull_request:
    types: [opened, synchronize, reopened]

concurrency:
  group: label-prod-suite-${{ github.event.pull_request.number }}
  cancel-in-progress: true

permissions:
  issues: write
  pull-requests: write

jobs:
  label:
    if: github.event.pull_request.head.repo.full_name == github.repository
    runs-on: ubuntu-latest
    timeout-minutes: 5
    env:
      GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}
      REPO: ${{ github.repository }}
      PR_NUMBER: ${{ github.event.pull_request.number }}
      LABEL_NAME: "prod-suite"
      # Adjust to match the repo's production test suite paths (must exclude verify/)
      PROD_SUITE_REGEX: '^(tests/|crates/[^/]+/tests/|apps/[^/]+/test/|infra/src/.+\.test\.ts$)'
    steps:
      - name: Sync prod-suite label
        shell: bash
        run: |
          set -euo pipefail

          changed_files="$(gh api --paginate "repos/${REPO}/pulls/${PR_NUMBER}/files" --jq '.[] | .filename, (.previous_filename // empty)')"
          matched=false
          while IFS= read -r path; do
            [ -n "$path" ] || continue
            case "$path" in
              verify/*) continue ;;
            esac
            if [[ "$path" =~ $PROD_SUITE_REGEX ]]; then
              matched=true
              break
            fi
          done <<<"$changed_files"

          labels="$(gh api --paginate "repos/${REPO}/issues/${PR_NUMBER}/labels" --jq '.[].name')"
          has_label=false
          if grep -Fxq "$LABEL_NAME" <<<"$labels"; then
            has_label=true
          fi

          if [ "$matched" = true ] && [ "$has_label" = false ]; then
            if ! gh api "repos/${REPO}/labels/${LABEL_NAME}" >/dev/null 2>&1; then
              if ! create_err="$(gh api -X POST "repos/${REPO}/labels" \
                -f name="$LABEL_NAME" \
                -f color="0E8A16" \
                -f description="Touches permanent production test suite" 2>&1)"; then
                if [[ "$create_err" == *"already_exists"* || "$create_err" == *"422"* ]]; then
                  echo "Label ${LABEL_NAME} already created concurrently."
                else
                  echo "$create_err" >&2
                  exit 1
                fi
              fi
            fi
            gh api -X POST "repos/${REPO}/issues/${PR_NUMBER}/labels" \
              -f "labels[]=${LABEL_NAME}"
            echo "Added label ${LABEL_NAME}."
          elif [ "$matched" = false ] && [ "$has_label" = true ]; then
            gh api -X DELETE "repos/${REPO}/issues/${PR_NUMBER}/labels/${LABEL_NAME}"
            echo "Removed label ${LABEL_NAME}."
          else
            echo "No label change needed (matched=${matched}, has_label=${has_label})."
          fi
```
