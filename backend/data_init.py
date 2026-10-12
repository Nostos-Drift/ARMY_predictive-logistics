import os
import sys

# Ensure data-generator can be executed
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "data-generator")))
from seed_data import generate_seed_data

if __name__ == "__main__":
    print("Initializing and seeding database...")
    generate_seed_data()
    print("Database initialization complete.")
