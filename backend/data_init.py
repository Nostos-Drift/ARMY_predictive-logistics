import os
import sys

# Seed database using app.db.seed
from app.db.session import wait_for_db
from app.db.seed import seed_database

if __name__ == "__main__":
    print("[data_init] Waiting for database readiness...")
    wait_for_db(max_retries=15, delay_seconds=2.0)
    print("[data_init] Initializing and seeding database...")
    seed_database()
    print("[data_init] Database initialization complete.")
