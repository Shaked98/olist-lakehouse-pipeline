# Olist Lakehouse Pipeline

The project shows end-to-end data pipeline using data engineering best practices on Databricks.

It turns raw e-commerce data from Olist into analytics tables.

These will help explore how delivery delays relate to review scores, and which product categories and states perform best.

**Status:** in progress. The project structure and bundle deployment are in place. The Bronze, Silver and Gold layers are next.

## Tech stack

- Databricks Free Edition (serverless compute, Unity Catalog)
- Databricks Asset Bundles and the Databricks CLI for deployment
- Git and GitHub for version control

## Project structure

| Path | Contents |
|---|---|
| `databricks.yml` | Bundle configuration and deployment target |
| `src/` | Pipeline code |
| `resources/` | Job and pipeline definitions |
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

The bundle uses a catalog named `workspace` by default. To use another one, add `--var="catalog=<name>"` to the bundle commands.

## Data

This project uses the [Brazilian E-Commerce Public Dataset by Olist](https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce), published on Kaggle by Olist under the [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) license.

The data is not included in this repo. The [MIT license](LICENSE) covers only the code, not the dataset.

## Design decisions

See [DECISIONS.md](DECISIONS.md).
