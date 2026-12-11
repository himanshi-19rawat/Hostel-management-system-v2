---
trigger: always_on
description: Automatically commit and push completed changes to the GitHub repository so live deployments stay updated.
---

# Push Changes to GitHub

- Whenever you make changes in this repository (or are introduced to a repository with a GitHub remote), stage, commit, and push the changes to GitHub (`git push origin main`) once verified, so that the live site reflects the updates.
- Ensure `.gitignore` continues to exclude `node_modules/`, `dist/`, and `.env`.
