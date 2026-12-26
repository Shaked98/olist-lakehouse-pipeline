from pyspark import pipelines as dp
from pyspark.sql import functions as F

BRONZE = spark.conf.get("bronze_schema")

# Rough box around Brazil; anything outside is a bad coordinate
IN_BRAZIL = F.col("lat").between(-34, 6) & F.col("lng").between(-74, -32)


@dp.materialized_view(name="geolocation", comment="One row per zip code prefix, with its median location")
@dp.expect_or_drop("valid_zip", "zip_code_prefix IS NOT NULL AND zip_code_prefix RLIKE '^[0-9]{5}$'")
@dp.expect("has_location", "latitude IS NOT NULL AND longitude IS NOT NULL")
def geolocation():
    points = spark.read.table(f"{BRONZE}.geolocation").select(
        F.col("geolocation_zip_code_prefix").alias("zip_code_prefix"),
        F.col("geolocation_lat").try_cast("double").alias("lat"),
        F.col("geolocation_lng").try_cast("double").alias("lng"),
        F.col("geolocation_city").alias("city"),
        F.col("geolocation_state").alias("state"),
    )
    # Bad points become null, which median ignores, so their prefix still keeps its city and state
    return points.groupBy("zip_code_prefix").agg(
        F.median(F.when(IN_BRAZIL, F.col("lat"))).alias("latitude"),
        F.median(F.when(IN_BRAZIL, F.col("lng"))).alias("longitude"),
        F.mode("city").alias("city"),
        F.mode("state").alias("state"),
    )
