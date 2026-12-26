from pyspark import pipelines as dp
from pyspark.sql import functions as F

SILVER = spark.conf.get("silver_schema")


def compare(name, expected, actual):
    """Return one row holding a total from Silver and the same total from Gold."""
    return expected.crossJoin(actual).select(F.lit(name).alias("check_name"), "expected", "actual")


def total(table, expression, alias):
    return spark.read.table(table).agg(F.expr(expression).cast("decimal(18,2)").alias(alias))


@dp.materialized_view(name="gold_checks", comment="Totals that must match between Silver and Gold; the run fails if not")
@dp.expect_or_fail("totals_match", "expected IS NOT NULL AND expected = actual")
def gold_checks():
    return (
        compare("order count", total(f"{SILVER}.orders", "count(*)", "expected"), total("fact_orders", "count(*)", "actual"))
        .unionByName(compare("item revenue", total(f"{SILVER}.order_items", "sum(price)", "expected"), total("fact_orders", "sum(items_total)", "actual")))
        .unionByName(compare("payments", total(f"{SILVER}.order_payments", "sum(payment_value)", "expected"), total("fact_orders", "sum(paid_total)", "actual")))
        .unionByName(compare("sales by item", total("fact_orders", "sum(sales_amount)", "expected"), total("fact_order_items", "sum(sales_amount)", "actual")))
        .unionByName(compare("sales by category", total("fact_orders", "sum(sales_amount)", "expected"), total("category_state_performance", "sum(sales)", "actual")))
    )
