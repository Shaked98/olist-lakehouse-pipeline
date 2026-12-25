# Decisions made

## 1. Deploying with Databricks Asset Bundles (DABs)

**Context:** I am developing on a local PC using VS Code and GitHub and need to get my code into Databricks in a reliable way.

**Decision:** I decided to use DABs for deployment instead of Git folders.

**Why:** DABs let me define jobs and pipelines as code, next to the source they run. Both are versioned, reviewed in the same PR and deployed together. A Git folder mainly syncs files, so I would have to manage the jobs and pipelines separately.

**Tradeoff:** Requires additional setup and adds a deploy step to each change, since changes need to be deployed before we can run them in Databricks. Also, changes in UI don't sync back to Git.

## 2. Keeping the raw data out of Git

**Context:** The project uses 9 CSV files from the Olist dataset on Kaggle.

**Decision:** I decided to keep it outside the repo, we will put them inside our Unity Catalog volume instead.

**Why:** Raw CSV data isn't required to show off the project, and anyway this is a public dataset which anyone can find inside Kaggle. The files also bloat the Git history so that's something we want to avoid.

**Tradeoff:** Requires people onboarding to download the dataset by themselves.
