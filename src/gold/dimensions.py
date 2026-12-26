from pyspark import pipelines as dp
from pyspark.sql import functions as F

SILVER = spark.conf.get("silver_schema")


@dp.materialized_view(
    name="dim_customers",
    comment="One row per customer_id (one per order); customer_unique_id is the person",
)
def dim_customers():
    customers = spark.read.table(f"{SILVER}.customers")
    locations = spark.read.table(f"{SILVER}.geolocation").select(
        F.col("zip_code_prefix").alias("customer_zip_code_prefix"), "latitude", "longitude"
    )
    # Left join: some zip prefixes have no known location
    return customers.join(locations, "customer_zip_code_prefix", "left").select(
        "customer_id",
        "customer_unique_id",
        "customer_zip_code_prefix",
        "customer_city",
        "customer_state",
        "latitude",
        "longitude",
    )


@dp.materialized_view(name="dim_products", comment="One row per product")
def dim_products():
    return spark.read.table(f"{SILVER}.products").drop("_ingested_at")
