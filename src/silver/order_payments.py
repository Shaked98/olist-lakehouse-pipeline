from pyspark import pipelines as dp
from pyspark.sql import functions as F

BRONZE = spark.conf.get("bronze_schema")
MONEY = "decimal(10,2)"


@dp.table(name="order_payments", comment="One row per payment; an order can have several")
@dp.expect_or_drop("valid_key", "order_id IS NOT NULL AND payment_sequential IS NOT NULL")
@dp.expect("valid_payment_value", "payment_value IS NOT NULL AND payment_value >= 0")
@dp.expect("known_payment_type", "payment_type IS NOT NULL AND payment_type <> 'not_defined'")
def order_payments():
    return spark.readStream.table(f"{BRONZE}.order_payments").select(
        "order_id",
        F.col("payment_sequential").try_cast("int").alias("payment_sequential"),
        "payment_type",
        F.col("payment_installments").try_cast("int").alias("payment_installments"),
        F.col("payment_value").try_cast(MONEY).alias("payment_value"),
        "_ingested_at",
    )
