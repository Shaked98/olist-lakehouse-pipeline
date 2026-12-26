from pyspark import pipelines as dp

BRONZE = spark.conf.get("bronze_schema")


@dp.table(name="sellers", comment="One row per seller")
@dp.expect_or_drop("valid_seller_id", "seller_id IS NOT NULL")
@dp.expect("valid_zip", "seller_zip_code_prefix IS NOT NULL AND seller_zip_code_prefix RLIKE '^[0-9]{5}$'")
def sellers():
    return spark.readStream.table(f"{BRONZE}.sellers").select(
        "seller_id",
        "seller_zip_code_prefix",
        "seller_city",
        "seller_state",
        "_ingested_at",
    )
