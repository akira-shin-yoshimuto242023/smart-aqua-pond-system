# backend/scripts/aggregator.py
import mysql.connector
import time
from datetime import datetime, timedelta

# 1. Connect to MySQL
db = mysql.connector.connect(
    host="localhost",
    user="root",
    password="your_password",
    database="aquapond_db"
)
cursor = db.cursor()

def aggregate_last_minute():
    # Get the average of the last 60 seconds
    sql = """
        SELECT 
            AVG(temperature), 
            AVG(ph_level), 
            AVG(ammonia_level), 
            AVG(feed_weight) 
        FROM sensor_readings 
        WHERE timestamp >= NOW() - INTERVAL 1 MINUTE
    """
    cursor.execute(sql)
    result = cursor.fetchone()
    
    if result[0] is not None:
        # Insert the average into the minute table
        insert_sql = """
            INSERT INTO sensor_readings_minute 
            (avg_temperature, avg_ph_level, avg_ammonia_level, avg_feed_weight) 
            VALUES (%s, %s, %s, %s)
        """
        cursor.execute(insert_sql, result)
        db.commit()
        print(f"✅ Minute Aggregation Saved: Temp {result[0]}°C")

def clean_old_raw_data():
    # Delete raw data older than 24 hours to save space
    sql = "DELETE FROM sensor_readings WHERE timestamp < NOW() - INTERVAL 1 DAY"
    cursor.execute(sql)
    db.commit()
    print("🧹 Old raw data cleaned up.")

# Run this loop forever (or schedule it with cron)
while True:
    aggregate_last_minute()
    time.sleep(60) # Wait 60 seconds before doing it again