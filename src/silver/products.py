from pyspark import pipelines as dp
from pyspark.sql import functions as F

BRONZE = spark.conf.get("bronze_schema")


def to_int(source, name=None):
    """Cast a string column to int, optionally renaming it. Unreadable values become null."""
    return F.col(source).try_cast("int").alias(name or source)


# A materialized view, not a streaming table: if a translation changes, existing products must update too
@dp.materialized_view(name="products", comment="One row per product, with the category name in English")
@dp.expect_or_drop("valid_product_id", "product_id IS NOT NULL")
@dp.expect("known_category", "product_category <> 'unknown'")
@dp.expect("valid_weight", "product_weight_g IS NOT NULL AND product_weight_g > 0")
def products():
    products = spark.read.table(f"{BRONZE}.products")
    translation = spark.read.table(f"{BRONZE}.product_category_name_translation").select(
        "product_category_name", "product_category_name_english"
    )

    # Left join: products without a category or a translation must be kept
    return products.join(translation, "product_category_name", "left").select(
        "product_id",
        # English name, else the Portuguese one, else 'unknown'
        F.coalesce("product_category_name_english", "product_category_name", F.lit("unknown")).alias("product_category"),
        # The source misspells "length" in these two columns
        to_int("product_name_lenght", "product_name_length"),
        to_int("product_description_lenght", "product_description_length"),
        to_int("product_photos_qty"),
        to_int("product_weight_g"),
        to_int("product_length_cm"),
        to_int("product_height_cm"),
        to_int("product_width_cm"),
        "_ingested_at",
    )
