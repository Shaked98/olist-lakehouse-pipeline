# Olist Lakehouse Pipeline

**[Open the live app](https://avrahamshaked.com/olist/)**

The project shows an end-to-end data pipeline using data engineering best practices on Databricks.

It turns raw e-commerce data from Olist into analytics tables.

These will help explore how delivery delays relate to review scores, and which product categories and states perform best.

![The overview page of the web app: headline numbers next to a map of Brazil made of dots, one for each area with orders](docs/images/overview.png)

## What the data shows

- **Reviews fall quickly once an order is late.** Orders that arrive on time or early average 4.29 out of 5. Up to a week late, the average is 2.72, and after that it is 1.70.
- **6.8% of delivered orders were late**, but this varies a lot by state: 4.5% in São Paulo and 12.1% in Rio de Janeiro.
- **March 2018 was the worst month**, with 19% of its orders delivered late. Sales peaked in November 2017, the month of Black Friday.

These are patterns, not proof that late delivery causes low scores. They cover the 97,905 orders placed from January 2017 to August 2018 that count as sales.

![Average review by days early or late: scores stay above 4 until the estimated day, then fall to about 1.9 at seven days late](docs/images/late-reviews.png)

## Architecture

![Architecture: Olist CSV files are loaded into Bronze with Auto Loader, cleaned in Silver and modelled in Gold, then used by an AI/BI dashboard and a web app](web/assets/architecture.svg)

- **Bronze** loads all nine source files as they are, and rerunning it adds nothing twice.
- **Silver** has eight typed tables with quality rules. A repeated key stops the run.
- **Gold** has two fact tables, two dimensions and three summary tables. The run fails unless five totals match between the layers.

## Web app

The app in `web/` is plain HTML, CSS and JavaScript, with no build step. It reads a snapshot of summaries exported from Gold, so it can be hosted anywhere and visitors don't need a Databricks login. Try the [live version](https://avrahamshaked.com/olist/), or open `web/index.html` in a browser.

You can pick a month, explore the map, compare two states, and sort and filter the product categories.

![Map of Brazil coloured by the share of late deliveries in each state, next to a list of states](docs/images/states.png)

## Tech stack

- Databricks Free Edition (serverless compute, Unity Catalog)
- Auto Loader and Delta Lake for ingestion
- Lakeflow declarative pipelines with data quality rules for Silver and Gold
- AI/BI dashboard, plus a web app in plain JavaScript and SVG
- pytest with local PySpark for the business rules
- Databricks Asset Bundles and the Databricks CLI for deployment
- Git and GitHub for version control

## Project structure

| Path | Contents |
|---|---|
| `databricks.yml` | Bundle configuration and deployment target |
| `src/` | Pipeline and dashboard code |
| `resources/` | Schema, Volume, job, pipeline and dashboard definitions |
| `scripts/` | Local helper scripts |
| `web/` | The web app and its data |
| `tests/` | Tests for the transformation logic |
| `docs/` | Screenshots |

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

7. Build the Silver tables:

   ```bash
   databricks bundle run silver_pipeline -t dev
   ```

   The run fails if any table's key is not unique.

8. Build the Gold tables:

   ```bash
   databricks bundle run gold_pipeline -t dev
   ```

   The dashboard was already deployed in step 3 and now has data to show. `databricks bundle summary -t dev` prints its link.

   From now on, one job can run Bronze, Silver and Gold in order:

   ```bash
   databricks bundle run refresh_all -t dev
   ```

   It also has a daily schedule, which is paused because the dataset doesn't change.

9. Optionally, export the data for the web app again. The IDs come from `databricks bundle summary -t dev` and `databricks warehouses list`:

   ```bash
   python scripts/export_web_data.py --schema <gold-schema> --warehouse-id <id>
   ```

   The script writes nothing if its totals differ from Gold.

The bundle uses a catalog named `workspace` by default. To use another one, add `--var="catalog=<name>"` to the bundle commands and change `workspace` in the upload path. The dashboard uses the SQL warehouse named `Serverless Starter Warehouse`; add `--var="warehouse_id=<id>"` to use another.

### Running the tests

The tests run locally, without Databricks. They need Python 3.11 and Java 11 or 17:

```bash
pip install -r requirements-dev.txt
pytest
```

### Reloading a table

To reload a Bronze table from scratch, reset the table and its checkpoint together:

1. Drop the table.
2. Delete its folder in the `checkpoints` Volume.
3. Run the job again.

If you delete only the checkpoint, the job appends every row again and duplicates the data.

After reloading a Bronze table, also run a full refresh of its Silver table, because streaming tables expect their source to only grow:

```bash
databricks bundle run silver_pipeline -t dev --full-refresh <table>
```

## Data

This project uses the [Brazilian E-Commerce Public Dataset by Olist](https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce), published on Kaggle by Olist under the [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) license.

Almost every order in the dataset (99.2%) has a review, which is unusually high. Findings about reviews describe these orders, not online shoppers in general.

The raw data is not included in this repo. `web/data.js` contains totals calculated from it and falls under the dataset's license. The [MIT license](LICENSE) covers only the code.

The web app uses the [Archivo](https://github.com/Omnibus-Type/Archivo) font under the [SIL Open Font License](web/assets/archivo-OFL.txt).

## Design decisions

See [DECISIONS.md](DECISIONS.md).
