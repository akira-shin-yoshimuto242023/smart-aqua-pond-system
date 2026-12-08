import mysql.connector
import time
from datetime import datetime

db = mysql.connector.connect(
    host="localhost",
    user="root",
    password="12BATman", # CHANGE THIS
    database="aquapond_db"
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