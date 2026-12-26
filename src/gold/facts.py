from pyspark import pipelines as dp

from transforms.orders import build_fact_order_items, build_fact_orders

SILVER = spark.conf.get("silver_schema")


@dp.materialized_view(
    name="fact_orders",
    comment="One row per order, with its sales, delivery delay and average review score",
    cluster_by=["purchase_date"],
)
def fact_orders():
    return build_fact_orders(
        orders=spark.read.table(f"{SILVER}.orders"),
        items=spark.read.table(f"{SILVER}.order_items"),
        payments=spark.read.table(f"{SILVER}.order_payments"),
        reviews=spark.read.table(f"{SILVER}.order_reviews"),
    )


@dp.materialized_view(
    name="fact_order_items",
    comment="One row per item in an order",
    cluster_by=["purchase_date", "product_id"],
)
def fact_order_items():
    return build_fact_order_items(
        items=spark.read.table(f"{SILVER}.order_items"),
        fact_orders=spark.read.table("fact_orders"),
    )
