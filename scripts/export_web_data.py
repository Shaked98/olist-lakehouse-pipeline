"""Export summaries of the Gold tables to web/data.js, the only data file the web app reads.

Usage: python scripts/export_web_data.py --schema <gold-schema> --warehouse-id <id>

Uses the login of the Databricks CLI. Only totals are exported, never single orders.
"""
import argparse
import json
import shutil
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

OUTPUT = Path(__file__).resolve().parent.parent / "web" / "data.js"

# Counts and sums rather than rates, so the app can add up rows and then divide
MEASURES = """
    count(*) AS orders,
    sum(sales) AS sales,
    count(is_late) AS delivered,
    count_if(is_late) AS late,
    count(review_score) AS reviewed,
    round(sum(review_score), 2) AS review_sum,
    count_if(is_low_review) AS low
"""

# Orders that count as sales, in the full months that monthly_sales covers
ORDERS = """
    SELECT o.*, o.sales_amount AS sales, c.customer_state AS state, c.latitude, c.longitude,
           date_format(o.purchase_month, 'yyyy-MM') AS month
    FROM fact_orders o JOIN dim_customers c USING (customer_id)
    WHERE o.is_sale AND o.purchase_month IN (SELECT purchase_month FROM monthly_sales)
"""

# One row per order and category, so an order counts once in each of its categories
CATEGORY_ORDERS = f"""
    SELECT i.category, i.sales, o.* EXCEPT (sales)
    FROM ({ORDERS}) o JOIN (
        SELECT order_id, product_category AS category, sum(sales_amount) AS sales
        FROM fact_order_items JOIN dim_products USING (product_id)
        GROUP BY ALL
    ) i USING (order_id)
"""

QUERIES = {
    "stateMonths": f"SELECT state, month, {MEASURES} FROM ({ORDERS}) GROUP BY ALL ORDER BY ALL",
    "categoryMonths": f"SELECT category, month, {MEASURES} FROM ({CATEGORY_ORDERS}) GROUP BY ALL ORDER BY ALL",
    "categoryStates": f"SELECT category, state, {MEASURES} FROM ({CATEGORY_ORDERS}) GROUP BY ALL ORDER BY ALL",
    # Review score for each day early (negative) or late (positive)
    "delays": f"""
        SELECT state, greatest(-31, least(31, delay_days)) AS day, count(*) AS reviewed,
               round(sum(review_score), 2) AS review_sum, count_if(is_low_review) AS low
        FROM ({ORDERS}) WHERE delay_days IS NOT NULL AND review_score IS NOT NULL
        GROUP BY ALL ORDER BY ALL
    """,
    # Customer locations, grouped into squares of a quarter degree (about 28 km)
    "map": f"""
        SELECT round(longitude * 4) / 4 AS lon, round(latitude * 4) / 4 AS lat,
               mode(state) AS state, count(*) AS orders
        FROM ({ORDERS}) WHERE latitude IS NOT NULL GROUP BY 1, 2 ORDER BY 1, 2
    """,
    "topDays": f"SELECT purchase_date AS date, count(*) AS orders FROM ({ORDERS}) GROUP BY 1 ORDER BY 2 DESC LIMIT 3",
    "expected": "SELECT sum(orders) AS orders, sum(sales) AS sales FROM monthly_sales",
}


def call_api(method, path, body=None):
    command = [shutil.which("databricks") or "databricks", "api", method, path]
    if body:
        command += ["--json", json.dumps(body)]
    result = subprocess.run(command, capture_output=True, text=True, encoding="utf-8")
    if result.returncode:
        sys.exit(f"Databricks CLI error: {result.stderr.strip()}")
    return json.loads(result.stdout)


def convert(value, type_name):
    if value is None or type_name in ("STRING", "DATE"):
        return value
    number = float(value)
    return int(number) if number.is_integer() else number


def run_query(sql, args):
    """Return the result as column names plus rows, which is smaller than a list of objects."""
    response = call_api("post", "/api/2.0/sql/statements", {
        "statement": sql,
        "warehouse_id": args.warehouse_id,
        "catalog": args.catalog,
        "schema": args.schema,
        "wait_timeout": "50s",
    })
    path = f"/api/2.0/sql/statements/{response['statement_id']}"
    while response["status"]["state"] in ("PENDING", "RUNNING"):
        time.sleep(2)
        response = call_api("get", path)
    if response["status"]["state"] != "SUCCEEDED":
        sys.exit(f"Query failed: {response['status']}")

    columns = response["manifest"]["schema"]["columns"]
    chunk = response["result"]
    rows = chunk.get("data_array", [])
    while chunk.get("next_chunk_internal_link"):
        chunk = call_api("get", chunk["next_chunk_internal_link"])
        rows += chunk["data_array"]
    return {
        "columns": [column["name"] for column in columns],
        "rows": [[convert(v, c["type_name"]) for v, c in zip(row, columns)] for row in rows],
    }


def total(table, column):
    index = table["columns"].index(column)
    return round(sum(row[index] for row in table["rows"]), 2)


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--schema", required=True, help="name of the deployed Gold schema")
    parser.add_argument("--warehouse-id", required=True)
    parser.add_argument("--catalog", default="workspace")
    args = parser.parse_args()

    with ThreadPoolExecutor(max_workers=4) as pool:
        tables = dict(zip(QUERIES, pool.map(lambda sql: run_query(sql, args), QUERIES.values())))

    # Stop before writing if a join lost or repeated any orders
    expected = tables.pop("expected")
    checks = [
        ("orders by state", total(tables["stateMonths"], "orders"), total(expected, "orders")),
        ("sales by state", total(tables["stateMonths"], "sales"), total(expected, "sales")),
        ("sales by category and month", total(tables["categoryMonths"], "sales"), total(expected, "sales")),
        ("sales by category and state", total(tables["categoryStates"], "sales"), total(expected, "sales")),
    ]
    for name, actual, wanted in checks:
        print(f"{name}: {actual:,.2f} (Gold: {wanted:,.2f})")
        if actual != wanted:
            sys.exit(f"Totals do not match for {name}. Nothing was written.")

    OUTPUT.write_text(
        "// Generated by scripts/export_web_data.py from the Gold tables. Do not edit.\n"
        "// Source: Brazilian E-Commerce Public Dataset by Olist (Kaggle), CC BY-NC-SA 4.0.\n"
        f"window.OLIST = {json.dumps(tables, separators=(',', ':'), ensure_ascii=False)};\n",
        encoding="utf-8",
        newline="\n",
    )
    print(f"Wrote {OUTPUT.name}, {OUTPUT.stat().st_size / 1024:,.0f} KB")


if __name__ == "__main__":
    main()
