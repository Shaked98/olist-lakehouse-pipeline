from datetime import date, datetime
from decimal import Decimal

import pytest
from pyspark.sql import SparkSession

from transforms.orders import (
    build_category_state_performance,
    build_delivery_vs_reviews,
    build_fact_order_items,
    build_fact_orders,
    build_monthly_sales,
)


@pytest.fixture(scope="session")
def spark():
    session = (
        SparkSession.builder.master("local[2]")
        .config("spark.sql.shuffle.partitions", "2")
        .config("spark.ui.enabled", "false")
        .getOrCreate()
    )
    yield session
    session.stop()


@pytest.fixture(scope="session")
def items(spark):
    rows = [
        ("late", 1, "p1", "s1", Decimal("45.90"), Decimal("23.10")),
        ("late", 2, "p2", "s1", Decimal("38.90"), Decimal("5.78")),
        ("same_day", 1, "p1", "s1", Decimal("10.00"), Decimal("1.00")),
        ("canceled", 1, "p1", "s1", Decimal("99.00"), Decimal("1.00")),
        ("partial_month", 1, "p1", "s1", Decimal("5.00"), Decimal("1.00")),
    ]
    schema = "order_id string, order_item_id int, product_id string, seller_id string, price decimal(10,2), freight_value decimal(10,2)"
    return spark.createDataFrame(rows, schema)


@pytest.fixture(scope="session")
def fact_orders(spark, items):
    bought, estimate = datetime(2018, 1, 5, 9), datetime(2018, 1, 20)
    orders = spark.createDataFrame(
        [
            ("late", "c1", "delivered", bought, datetime(2018, 1, 23, 10), estimate),
            # Arrives in the afternoon of the estimated day, so it is not late
            ("same_day", "c2", "delivered", bought, datetime(2018, 1, 20, 15), estimate),
            ("canceled", "c3", "canceled", bought, None, estimate),
            ("no_items", "c4", "shipped", bought, None, estimate),
            ("partial_month", "c5", "shipped", datetime(2018, 9, 3), None, estimate),
        ],
        "order_id string, customer_id string, order_status string, order_purchase_timestamp timestamp, "
        "order_delivered_customer_date timestamp, order_estimated_delivery_date timestamp",
    )
    payments = spark.createDataFrame(
        [("late", Decimal("63.68")), ("late", Decimal("50.00")), ("same_day", Decimal("11.00"))],
        "order_id string, payment_value decimal(10,2)",
    )
    reviews = spark.createDataFrame([("late", 1), ("late", 2), ("same_day", 5)], "order_id string, review_score int")
    return build_fact_orders(orders, items, payments, reviews).cache()


@pytest.fixture(scope="session")
def by_id(fact_orders):
    return {row.order_id: row for row in fact_orders.collect()}


def test_items_and_payments_do_not_multiply(by_id):
    assert len(by_id) == 5
    assert by_id["late"].items_total == Decimal("84.80")
    assert by_id["late"].paid_total == Decimal("113.68")


def test_late_compares_dates_not_times(by_id):
    assert (by_id["late"].delay_days, by_id["late"].is_late) == (3, True)
    assert (by_id["same_day"].delay_days, by_id["same_day"].is_late) == (0, False)
    assert by_id["canceled"].is_late is None


def test_sales_exclude_canceled_and_empty_orders(by_id):
    assert by_id["canceled"].sales_amount == 0
    assert by_id["canceled"].items_total == Decimal("99.00")
    assert not by_id["no_items"].is_sale


def test_low_review_uses_the_average_score(by_id):
    assert (by_id["late"].review_score, by_id["late"].is_low_review) == (1.5, True)
    assert by_id["canceled"].is_low_review is None


def test_monthly_sales_leaves_out_partial_months(fact_orders):
    rows = build_monthly_sales(fact_orders).collect()
    assert [(r.purchase_month, r.orders, r.sales) for r in rows] == [(date(2018, 1, 1), 2, Decimal("94.80"))]


def test_delivery_groups(fact_orders):
    rows = {r.delivery_group: r for r in build_delivery_vs_reviews(fact_orders).collect()}
    assert set(rows) == {"3. On the estimated day", "4. 1-7 days late"}
    assert rows["4. 1-7 days late"].low_review_rate == 1.0


def test_order_counts_once_per_category(spark, items, fact_orders):
    products = spark.createDataFrame([("p1", "toys"), ("p2", "toys")], "product_id string, product_category string")
    customers = spark.createDataFrame([(f"c{i}", "SP") for i in range(1, 6)], "customer_id string, customer_state string")
    fact_items = build_fact_order_items(items, fact_orders)
    [row] = build_category_state_performance(fact_items, fact_orders, products, customers).collect()
    assert (row.orders, row["items"], row.sales) == (3, 4, Decimal("99.80"))
    assert (row.delivered_orders, row.late_orders, row.low_review_orders) == (2, 1, 1)
