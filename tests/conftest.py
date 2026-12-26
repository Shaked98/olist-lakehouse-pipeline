import os
import sys

# Make Spark's workers use the same Python as the tests, even if several versions are installed
os.environ["PYSPARK_PYTHON"] = sys.executable
os.environ["PYSPARK_DRIVER_PYTHON"] = sys.executable
