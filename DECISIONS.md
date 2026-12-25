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

## 3. Keeping the development prefix on schema names

**Context:** Free Edition gives me a single workspace, so dev and a future prod target have to share it.

**Decision:** I keep the prefix that development mode adds, so `bronze` becomes `dev_<user>_bronze`.

**Why:** Dev and prod can live in the same catalog without overwriting each other.

**Tradeoff:** Dev names are longer, and code can't hardcode a schema name. The job passes it in as a parameter.

## 4. Storing Bronze columns as strings

**Context:** Auto Loader can infer column types from the CSV files.

**Decision:** I keep every source column as a string in Bronze and set the types in Silver.

**Why:** Bronze should match the source. Type inference could turn the zip code `01310` into `1310`, and one badly formatted value shouldn't affect ingestion.

**Tradeoff:** Bronze isn't convenient to query directly, and Silver has to cast every column.

## 5. One parameterized notebook for all Bronze tables

**Context:** All nine CSV files are ingested in the same way.

**Decision:** One notebook takes the table name as a parameter, and a for-each task runs it once per table.

**Why:** A fix applies to every table at once. Each table still has its own source folder, checkpoint and target table, so they can run in parallel and be reloaded separately.

**Tradeoff:** All tables share the same reader options. Only the reviews file needs `multiLine`, but every file is read with it, so Spark can't split large files.