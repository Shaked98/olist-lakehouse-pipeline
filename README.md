# Olist Lakehouse Pipeline

The project shows an end-to-end data pipeline using data engineering best practices on Databricks.

It turns raw e-commerce data from Olist into analytics tables.

These will help explore how delivery delays relate to review scores, and which product categories and states perform best.

**Status:** in progress. The Bronze layer loads all nine source tables. Silver, Gold and the dashboard are next.

## Tech stack

- Databricks Free Edition (serverless compute, Unity Catalog)
- Auto Loader and Delta Lake for ingestion
- Databricks Asset Bundles and the Databricks CLI for deployment
- Git and GitHub for version control

## Project structure

| Path | Contents |
|---|---|
| `databricks.yml` | Bundle configuration and deployment target |
| `src/` | Pipeline code |
| `resources/` | Schema, Volume and job definitions |
| `scripts/` | Local helper scripts |
| `tests/` | Tests for the transformation logic |
| `docs/` | Architecture diagram and screenshots |

Some folders are placeholders until their phase is built.

## Setup

You need a Databricks workspace with Unity Catalog and the [Databricks CLI](https://docs.databricks.com/dev-tools/cli/install.html).

1. Clone the repo:

   ```bash
   git clone https://github.com/Shaked98/olist-lakehouse-pipeline.git
   cd olist-lakehouse-pipeline
   ```

2. Log in to your workspace:

   ```bash
   databricks auth login --host <your-workspace-url>
   ```

3. Validate and deploy the bundle:

   ```bash
   databricks bundle validate -t dev
   databricks bundle deploy -t dev
   ```

4. Download the [dataset](https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce) and extract it outside the repo. Optionally, profile the files first. This flags any CSV with line breaks inside its values:

   ```bash
   python scripts/profile_csvs.py <data-folder>
   ```

5. Upload each CSV to its own folder in the `raw_files` Volume (Bash). To find your Bronze schema name, run `databricks bundle summary -t dev`.

   ```bash
   (
     cd <data-folder> || exit
     V=dbfs:/Volumes/workspace/<bronze-schema>/raw_files
     for f in *.csv; do
       t=${f%.csv}; t=${t#olist_}; t=${t%_dataset}
       databricks fs mkdir "$V/$t" && databricks fs cp "$f" "$V/$t/$f"
     done
   )
   ```

6. Load the Bronze tables:

   ```bash
   databricks bundle run bronze_ingestion -t dev
   ```

The job is safe to rerun: files that are already loaded are skipped.

The bundle uses a catalog named `workspace` by default. To use another one, add `--var="catalog=<name>"` to the bundle commands and change `workspace` in the upload path.

### Reloading a table

To reload a Bronze table from scratch, reset the table and its checkpoint together:

1. Drop the table.
2. Delete its folder in the `checkpoints` Volume.
3. Run the job again.

If you delete only the checkpoint, the job appends every row again and duplicates the data.

## Data

This project uses the [Brazilian E-Commerce Public Dataset by Olist](https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce), published on Kaggle by Olist under the [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) license.

The data is not included in this repo. The [MIT license](LICENSE) covers only the code, not the dataset.

## Design decisions

See [DECISIONS.md](DECISIONS.md).
