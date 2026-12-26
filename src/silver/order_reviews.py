from pyspark import pipelines as dp
from pyspark.sql import functions as F

BRONZE = spark.conf.get("bronze_schema")
TS_FORMAT = F.lit("yyyy-MM-dd HH:mm:ss")


def to_ts(name):
    """Cast a string column to a timestamp. Unreadable values become null."""
    return F.try_to_timestamp(F.col(name), TS_FORMAT).alias(name)


@dp.table(name="order_reviews", comment="One row per review and order; a review can cover several orders")
@dp.expect_or_drop("valid_key", "review_id IS NOT NULL AND order_id IS NOT NULL")
@dp.expect("valid_score", "review_score IS NOT NULL AND review_score BETWEEN 1 AND 5")
def order_reviews():
    return spark.readStream.table(f"{BRONZE}.order_reviews").select(
        "review_id",
        "order_id",
        F.col("review_score").try_cast("int").alias("review_score"),
        "review_comment_title",
        "review_comment_message",
        to_ts("review_creation_date"),
        to_ts("review_answer_timestamp"),
        "_ingested_at",
    )
