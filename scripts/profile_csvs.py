"""Profile raw CSVs before ingestion: find values that contain line breaks.

Usage: python scripts/profile_csvs.py <folder>
"""
import csv
import sys
from pathlib import Path


def count_lines(path):
    """Count the physical lines in the file."""
    with open(path, "rb") as f:
        return sum(1 for _ in f)


def count_records(path):
    """Count the real CSV records, without the header."""
    # utf-8-sig drops a BOM if there is one; the csv module needs newline=""
    with open(path, encoding="utf-8-sig", newline="") as f:
        reader = csv.reader(f)
        next(reader)  # skip the header
        return sum(1 for _ in reader)


def main():
    if len(sys.argv) != 2:
        sys.exit("Usage: python scripts/profile_csvs.py <folder>")

    paths = sorted(Path(sys.argv[1]).glob("*.csv"))
    if not paths:
        sys.exit(f"No CSV files found in {sys.argv[1]}")

    for path in paths:
        lines = count_lines(path)
        records = count_records(path)
        extra = lines - records - 1  # 1 for the header
        flag = "<- needs multiLine" if extra > 0 else ""
        print(f"{path.name:<42} lines={lines:>8} records={records:>8} extra={extra:>5} {flag}")


if __name__ == "__main__":
    main()
