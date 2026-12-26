from pyspark import pipelines as dp
from pyspark.sql import functions as F

BRONZE = spark.conf.get("bronze_schema")
TS_FORMAT = F.lit("yyyy-MM-dd HH:mm:ss")


def to_ts(name):
    """Cast a string column to a timestamp. Unreadable values become null."""
    return F.try_to_timestamp(F.col(name), TS_FORMAT).alias(name)


@dp.table(name="orders", comment="One row per order, with typed timestamps")
@dp.expect_or_drop("valid_order_id", "order_id IS NOT NULL")
@dp.expect_or_drop("valid_purchase_date", "order_purchase_timestamp IS NOT NULL")
@dp.expect("delivered_has_date", "order_status <> 'delivered' OR order_delivered_customer_date IS NOT NULL")
def orders():
    return spark.readStream.table(f"{BRONZE}.orders").select(
        "order_id",
        "customer_id",
        "order_status",
        to_ts("order_purchase_timestamp"),
        to_ts("order_delivered_customer_date"),
        to_ts("order_delivered_carrier_date"),
        to_ts("order_approved_at"),
        to_ts("order_estimated_delivery_date"),
        "_ingested_at",
    )