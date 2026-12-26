from pyspark import pipelines as dp

from transforms.orders import (
    build_category_state_performance,
    build_delivery_vs_reviews,
    build_monthly_sales,
)


@dp.materialized_view(name="monthly_sales", comment="Orders and sales per month, for full months only")
def monthly_sales():
    return build_monthly_sales(spark.read.table("fact_orders"))


@dp.materialized_view(name="delivery_vs_reviews", comment="Review scores by how early or late the order arrived")
def delivery_vs_reviews():
    return build_delivery_vs_reviews(spark.read.table("fact_orders"))


@dp.materialized_view(
    name="category_state_performance",
    comment="Sales, late deliveries and low reviews by product category and customer state",
)
def category_state_performance():
    return build_category_state_performance(
        fact_order_items=spark.read.table("fact_order_items"),
        fact_orders=spark.read.table("fact_orders"),
        products=spark.read.table("dim_products"),
        customers=spark.read.table("dim_customers"),
    )
