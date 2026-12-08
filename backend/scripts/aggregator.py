import os
import sys
import mysql.connector
import time
from datetime import datetime
from dotenv import load_dotenv

# A cp1252 console cannot encode the emoji in the log lines below; without this the script dies.
sys.stdout.reconfigure(errors="replace")

HERE = os.path.dirname(os.path.abspath(__file__))
load_dotenv(os.path.join(HERE, "..", ".env"))

MISSING = [name for name in ("DB_USER", "DB_PASSWORD", "DB_NAME") if not os.environ.get(name)]
if MISSING:
    raise SystemExit(
        f"Set {', '.join(MISSING)} in backend/.env (copy backend/.env.example and fill it in)."
    )

db = mysql.connector.connect(
    host=os.environ.get("DB_HOST", "localhost"),
    port=int(os.environ.get("DB_PORT", "3306")),
    user=os.environ["DB_USER"],
    password=os.environ["DB_PASSWORD"],
    database=os.environ["DB_NAME"],
)
cursor = db.cursor()

def aggregate_minute():
    print(f"⏳ [{datetime.now().strftime('%H:%M:%S')}] Running minute aggregation...")
    
    # 1. Get the average of ALL sensors in the last 60 seconds
    sql = """
        SELECT 
            AVG(temperature), 
            AVG(ph_level), 
            AVG(ammonia_level), 
            AVG(feed_weight),
            AVG(tds_ppm),
            AVG(turbidity_voltage),
            AVG(water_level)
        FROM sensor_readings 
        WHERE timestamp >= NOW() - INTERVAL 1 MINUTE
    """
    cursor.execute(sql)
    result = cursor.fetchone()
    
    # 2. If there is data, insert it into the minute table
    if result[0] is not None:
        insert_sql = """
            INSERT INTO sensor_readings_minute 
            (avg_temperature, avg_ph_level, avg_ammonia_level, avg_feed_weight, avg_tds_ppm, avg_turbidity_voltage, avg_water_level) 
            VALUES (%s, %s, %s, %s, %s, %s, %s)
        """
        cursor.execute(insert_sql, result)
        db.commit()
        print(f"✅ Saved Minute Average: Temp {result[0]}°C | TDS {result[4]}ppm")

# --- MAIN LOOP ---
while True:
    aggregate_minute()
    time.sleep(60) # Run every 60 seconds