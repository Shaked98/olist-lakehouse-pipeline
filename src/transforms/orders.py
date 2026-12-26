"""Business rules for orders. Plain DataFrame functions, so they can be tested without a pipeline."""
from pyspark.sql import functions as F

NOT_SOLD = ["canceled", "unavailable"]
FIRST_FULL_MONTH = "2017-01-01"
LAST_FULL_MONTH = "2018-08-01"


def build_fact_orders(orders, items, payments, reviews):
    """Return one row per order, with its sales, delivery and review measures."""
    # Reduce each table to one row per order before joining, or the rows would multiply
    items = items.groupBy("order_id").agg(
        F.count("*").alias("item_count"),
        F.sum("price").alias("items_total"),
        F.sum("freight_value").alias("freight_total"),
    )
    payments = payments.groupBy("order_id").agg(F.sum("payment_value").alias("paid_total"))
    reviews = reviews.groupBy("order_id").agg(F.avg("review_score").alias("review_score"))

    delivered = F.col("order_status") == "delivered"
    purchase_date = F.to_date("order_purchase_timestamp")
    delivered_date = F.to_date("order_delivered_customer_date")
    estimated_date = F.to_date("order_estimated_delivery_date")

    return (
        orders.join(items, "order_id", "left")
        .join(payments, "order_id", "left")
        .join(reviews, "order_id", "left")
        .withColumn("item_count", F.coalesce("item_count", F.lit(0)))
        .withColumn("is_sale", ~F.col("order_status").isin(NOT_SOLD) & (F.col("item_count") > 0))
        # Null unless the order was delivered and has a delivery date
        .withColumn("delay_days", F.when(delivered, F.datediff(delivered_date, estimated_date)))
        .select(
            "order_id",
            "customer_id",
            "order_status",
            purchase_date.alias("purchase_date"),
            F.trunc(purchase_date, "month").alias("purchase_month"),
            delivered_date.alias("delivered_date"),
            estimated_date.alias("estimated_date"),
            "delay_days",
            (F.col("delay_days") > 0).alias("is_late"),
            "is_sale",
            "item_count",
            "items_total",
            F.when(F.col("is_sale"), F.col("items_total")).otherwise(F.lit(0)).cast("decimal(12,2)").alias("sales_amount"),
            "freight_total",
            "paid_total",
            "review_score",
            (F.col("review_score") <= 2).alias("is_low_review"),
        )
    )


def build_fact_order_items(items, fact_orders):
    """Return one row per item, with the order details needed to analyze product sales."""
    orders = fact_orders.select("order_id", "customer_id", "purchase_date", "purchase_month", "is_sale")
    return items.join(orders, "order_id").select(
        "order_id",
        "order_item_id",
        "product_id",
        "seller_id",
        "customer_id",
        "purchase_date",
        "purchase_month",
        "is_sale",
        "price",
        F.when(F.col("is_sale"), F.col("price")).otherwise(F.lit(0)).cast("decimal(12,2)").alias("sales_amount"),
        "freight_value",
    )


def build_monthly_sales(fact_orders):
    """Return one row per full month. The partial months at both ends are left out."""
    return (
        fact_orders.where("is_sale")
        .where(F.col("purchase_month").between(F.lit(FIRST_FULL_MONTH).cast("date"), F.lit(LAST_FULL_MONTH).cast("date")))
        .groupBy("purchase_month")
        .agg(
            F.count("*").alias("orders"),
            F.sum("sales_amount").alias("sales"),
            F.round(F.sum("sales_amount") / F.count("*"), 2).alias("average_order_value"),
        )
    )


def build_delivery_vs_reviews(fact_orders):
    """Return one row per delivery delay group, for delivered orders that have a review."""
    delay = F.col("delay_days")
    group = (
        F.when(delay <= -8, "1. 8+ days early")
        .when(delay <= -1, "2. 1-7 days early")
        .when(delay == 0, "3. On the estimated day")
        .when(delay <= 7, "4. 1-7 days late")
        .otherwise("5. 8+ days late")
    )
    return (
        fact_orders.where("delay_days IS NOT NULL AND review_score IS NOT NULL")
        .groupBy(group.alias("delivery_group"))
        .agg(
            F.count("*").alias("reviewed_orders"),
            F.round(F.avg("review_score"), 2).alias("average_review_score"),
            F.round(F.avg(F.col("is_low_review").cast("int")), 4).alias("low_review_rate"),
        )
    )


def build_category_state_performance(fact_order_items, fact_orders, products, customers):
    """Return one row per product category and customer state.

    Holds counts rather than rates, so a dashboard can add up rows and then divide.
    An order with items from two categories counts once in each of them.
    """
    keys = ["product_category", "customer_state"]
    # One row per category and order, so an order with several items is counted once per category
    per_order = (
        fact_order_items.where("is_sale")
        .join(products.select("product_id", "product_category"), "product_id")
        .groupBy("order_id", "product_category")
        .agg(F.count("*").alias("items"), F.sum("sales_amount").alias("sales"))
    )
    orders = fact_orders.select("order_id", "customer_id", "is_late", "review_score", "is_low_review")
    return (
        per_order.join(orders, "order_id")
        .join(customers.select("customer_id", "customer_state"), "customer_id")
        .groupBy(*keys)
        .agg(
            F.count("*").alias("orders"),
            F.sum("items").alias("items"),
            F.sum("sales").alias("sales"),
            F.count("is_late").alias("delivered_orders"),
            F.count_if("is_late").alias("late_orders"),
            F.count("review_score").alias("reviewed_orders"),
            F.count_if("is_low_review").alias("low_review_orders"),
        )
    )
