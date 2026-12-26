from pyspark import pipelines as dp
from pyspark.sql import functions as F

BRONZE = spark.conf.get("bronze_schema")
MONEY = "decimal(10,2)"


@dp.table(name="order_items", comment="One row per order item, with typed prices")
@dp.expect_or_drop("valid_key", "order_id IS NOT NULL AND order_item_id IS NOT NULL")
@dp.expect("valid_price", "price IS NOT NULL AND price > 0")
def order_items():
    return spark.readStream.table(f"{BRONZE}.order_items").select(
        "order_id",
        F.col("order_item_id").try_cast("int").alias("order_item_id"),
        "product_id",
        "seller_id",
        F.try_to_timestamp("shipping_limit_date", F.lit("yyyy-MM-dd HH:mm:ss")).alias("shipping_limit_date"),
        F.col("price").try_cast(MONEY).alias("price"),
        F.col("freight_value").try_cast(MONEY).alias("freight_value"),
        "_ingested_at",
    )