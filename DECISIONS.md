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

## 6. A declarative pipeline for Silver

**Context:** Silver has eight related tables that need typing, cleaning and quality rules.

**Decision:** I use a declarative Lakeflow pipeline instead of notebooks like the one in Bronze.

**Why:** I define what each table should contain, and the pipeline handles the run order, checkpoints and quality metrics. Tables that only need typing are streaming tables, so each run processes only new rows. `products` and `geolocation` are materialized views, because a changed translation or a new coordinate has to update existing rows.

**Tradeoff:** I have less control over how each step runs, and the code only runs inside a pipeline, so it's harder to test locally.

## 7. One row per zip code prefix in `geolocation`

**Context:** The source has about 1 million rows for 19,015 zip code prefixes, with different city spellings and a few points outside Brazil.

**Decision:** Silver keeps one row per prefix, with the median coordinates and the most common city and state. Points outside Brazil are ignored.

**Why:** Joining orders to the raw table would multiply the orders and inflate revenue. The median is barely affected by a few wrong points, unlike the average.

**Tradeoff:** Exact locations inside a prefix are lost. Four prefixes have only invalid points, so they have a city and state but no coordinates.

## 8. When to drop, count or fail on bad data

**Context:** Pipeline rules can drop a bad row, count it or stop the run.

**Decision:** I drop rows that can't be used, such as those without a key. I count rows with a questionable value but keep them. The run fails if a table's key is not unique.

**Why:** Eight orders are marked as delivered but have no delivery date. They are still real sales, so dropping them would make revenue wrong. A repeated key is different: it would silently inflate every total built on that table.

**Tradeoff:** Gold has to handle the questionable values that Silver keeps. The key check runs after the tables are updated, so it reports duplicates but doesn't undo them.

## 9. What counts as a sale and a late delivery

**Context:** The source has no column for either one, and different definitions give different results.

**Decision:** Sales are item prices without shipping, for orders that were not canceled or unavailable. An order is late if it was delivered on a later date than estimated. Sales are reported by purchase date, only for the full months from January 2017 to August 2018.

**Why:** Shipping isn't product revenue. The estimated delivery has no meaningful time of day, so comparing exact times would mark orders that arrived on the promised day as late. The partial months at both ends would look like a collapse in sales.

**Tradeoff:** Sales don't match the amount customers paid, which includes shipping. Orders that were never delivered have no delay, so they are missing from the late rate.

## 10. Business rules in plain functions

**Context:** Pipeline code only runs inside a pipeline, which makes it hard to test (see decision 6).

**Decision:** The Gold calculations are plain functions in `src/transforms`. The pipeline files only read the tables and call them.

**Why:** I can test the rules on my laptop with a few hand-written rows, including an order with several items and payments that would double its sales if joined wrongly.

**Tradeoff:** There is one more layer to follow when reading the code. The tests don't cover the pipeline setup itself, so I still need a run in dev.

## 11. A web app that reads a snapshot

**Context:** I want visitors to my website to explore the results. The AI/BI dashboard lives in my workspace, and on Free Edition a Databricks App stops 24 hours after it starts.

**Decision:** I keep the dashboard in Databricks and also built a static web app. A script exports summaries from Gold to one file, which the app reads.

**Why:** The app is always available, costs nothing to run and needs no login or access to my workspace. The dataset is historical, so a snapshot doesn't go out of date.

**Tradeoff:** If Gold changes, I have to run the export again and commit the new file. The app adds up counts and calculates rates itself, so those formulas exist in both places.
