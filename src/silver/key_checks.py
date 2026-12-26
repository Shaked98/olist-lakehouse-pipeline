from functools import reduce

from pyspark import pipelines as dp
from pyspark.sql import functions as F

# The columns that must be unique in each Silver table
KEYS = {
    "customers": ["customer_id"],
    "geolocation": ["zip_code_prefix"],
    "order_items": ["order_id", "order_item_id"],
    "order_payments": ["order_id", "payment_sequential"],
    "order_reviews": ["review_id", "order_id"],
    "orders": ["order_id"],
    "products": ["product_id"],
    "sellers": ["seller_id"],
}


def check_key(table, keys):
    """Return one row comparing a table's row count with its number of unique keys."""
    return (
        spark.read.table(table)
        .agg(F.count("*").alias("row_count"), F.count_distinct(*keys).alias("unique_keys"))
        .select(F.lit(table).alias("table_name"), "row_count", "unique_keys")
    )


@dp.materialized_view(name="key_checks", comment="One row per Silver table; the run fails if a key repeats")
@dp.expect_or_fail("unique_key", "row_count = unique_keys")
def key_checks():
    return reduce(lambda a, b: a.unionByName(b), [check_key(t, k) for t, k in KEYS.items()])
