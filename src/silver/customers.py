from pyspark import pipelines as dp

BRONZE = spark.conf.get("bronze_schema")


@dp.table(name="customers", comment="One row per customer_id (one per order); customer_unique_id is the person")
@dp.expect_or_drop("valid_customer_id", "customer_id IS NOT NULL")
@dp.expect("valid_unique_id", "customer_unique_id IS NOT NULL")
@dp.expect("valid_zip", "customer_zip_code_prefix IS NOT NULL AND customer_zip_code_prefix RLIKE '^[0-9]{5}$'")
def customers():
    return spark.readStream.table(f"{BRONZE}.customers").select(
        "customer_id",
        "customer_unique_id",
        "customer_zip_code_prefix",
        "customer_city",
        "customer_state",
        "_ingested_at",
    )
