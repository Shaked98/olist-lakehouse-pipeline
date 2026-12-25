# Databricks notebook source
from pyspark.sql import functions as F

dbutils.widgets.text("catalog", "")
dbutils.widgets.text("schema", "")
dbutils.widgets.text("table", "")
catalog = dbutils.widgets.get("catalog")
schema = dbutils.widgets.get("schema")
table = dbutils.widgets.get("table")

volumes = f"/Volumes/{catalog}/{schema}"
source_path = f"{volumes}/raw_files/{table}"
state_path = f"{volumes}/checkpoints/{table}"

# COMMAND ----------

df = (
    spark.readStream.format("cloudFiles")
    .option("cloudFiles.format", "csv")
    .option("cloudFiles.schemaLocation", f"{state_path}/schema")
    .option("header", "true")
    # Reviews contain line breaks and "" quotes inside the text
    .option("multiLine", "true")
    .option("escape", '"')
    .load(source_path)
    .withColumn("_ingested_at", F.current_timestamp())
    .withColumn("_source_file", F.col("_metadata.file_path"))
)

# COMMAND ----------

query = (
    df.writeStream
    .option("checkpointLocation", f"{state_path}/checkpoint")
    .trigger(availableNow=True)
    .toTable(f"{catalog}.{schema}.{table}")
)
query.awaitTermination()