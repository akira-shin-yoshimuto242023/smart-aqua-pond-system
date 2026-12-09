// Smart Aqua pond node for the ESP32.
// Reads the pond probes, posts the real values to the backend, and applies the
// relay states set in the dashboard.
//
// Wire map
//   DS18B20 data          GPIO 4
//   HC-SR04 trig / echo   GPIO 5 / GPIO 34
//   ADS1115 over I2C      SDA 21, SCL 22 (A0 pH, A1 ammonia, A2 TDS, A3 turbidity)
//   HX711 data / clock    GPIO 16 / GPIO 17
//   Uno link (UART1)      RX 18, TX 15
//   Relay inlet           GPIO 26
//   Relay outlet          GPIO 27
//   Relay peristaltic     GPIO 14
//   Relay aerator         GPIO 25 (always on)
//   Relay fans            GPIO 32

#include <WiFi.h>
#include <HTTPClient.h>
#include <Wire.h>
#include <math.h>
#include <OneWire.h>
#include <DallasTemperature.h>
#include <Adafruit_ADS1X15.h>
#include "HX711.h"
#include <HardwareSerial.h>

// The device key is written here from backend/.env (DEVICE_API_KEY) and is kept
// out of git by .gitignore.
#include "device_secrets.h"

// ===================== Network =====================
const char* WIFI_SSID = "SMART_AQUA_POND";
const char* WIFI_PASSWORD = "aqua12345";

// The computer that runs the backend, with no trailing slash.
const char* BACKEND_URL = "http://192.168.137.1:5000";

const unsigned long POST_INTERVAL_MS = 5000;   // send the probes every 5 s
const unsigned long POLL_INTERVAL_MS = 1000;   // read the relay states every 1 s
const unsigned long WIFI_RETRY_MS = 5000;
const unsigned long HTTP_TIMEOUT_MS = 5000;

// ===================== Pins =====================
#define ONE_WIRE_BUS 4
#define TRIG_PIN 5
#define ECHO_PIN 34
#define LOADCELL_DOUT_PIN 16
#define LOADCELL_SCK_PIN 17

// ===================== Relays =====================
// key is the device_controls key in the backend. An empty key means the board
// keeps the relay on and the dashboard cannot change it.
struct RelayConfig {
  const char* key;
  int pin;
};

RelayConfig RELAYS[] = {
  { "inlet_pump", 26 },
  { "outlet_pump", 27 },
  { "peristaltic_actuator", 14 },
  { "fans", 32 },
  { "", 25 },  // aerator: always on
};
const int RELAY_COUNT = sizeof(RELAYS) / sizeof(RELAYS[0]);

// Most relay modules are active-low. Set to false if the module turns on with HIGH.
const bool RELAY_ACTIVE_LOW = true;

bool relayStates[RELAY_COUNT] = { false, false, false, false, true };

// ===================== Calibration =====================
// pH: the module output measured in two buffer solutions.
const float PH_VOLTS_AT_4 = 1.847;
const float PH_VOLTS_AT_8 = 1.019;

// Ammonia: mg/L for each volt of the module output. Starting value only. Compare
// with a test kit in the pond water and change it before you trust the reading.
const float AMMONIA_MG_PER_L_PER_VOLT = 1.0;

// Load cell: the HX711 scale factor for grams.
const float LOAD_CELL_COUNTS_PER_GRAM = 553.36;

OneWire oneWire(ONE_WIRE_BUS);
DallasTemperature sensors(&oneWire);
Adafruit_ADS1115 ads;
HX711 scale;
HardwareSerial UnoSerial(1);

unsigned long lastPostAt = 0;
unsigned long lastPollAt = 0;
unsigned long lastWifiAttemptAt = 0;
bool wifiConnected = false;

// ===================== Relays =====================
void applyRelays() {
  for (int index = 0; index < RELAY_COUNT; index++) {
    bool on = RELAYS[index].key[0] == '\0' ? true : relayStates[index];
    digitalWrite(RELAYS[index].pin, (on ^ RELAY_ACTIVE_LOW) ? HIGH : LOW);
  }
}

// Reads "device_key":"fans" ... "is_on":true from the backend reply.
bool parseControlState(const String& payload, const char* controlKey, bool previousState) {
  String keyMarker = String("\"device_key\":\"") + controlKey + "\"";
  int keyPosition = payload.indexOf(keyMarker);
  if (keyPosition < 0) return previousState;

  int statePosition = payload.indexOf("\"is_on\":", keyPosition);
  if (statePosition < 0) return previousState;

  int valueStart = statePosition + 8;
  int valueEnd = valueStart + 5;
  if (valueEnd > (int)payload.length()) valueEnd = payload.length();

  return payload.substring(valueStart, valueEnd).indexOf("true") >= 0;
}

void pollControls() {
  HTTPClient http;
  http.begin(String(BACKEND_URL) + "/api/controls/device");
  http.addHeader("x-device-key", DEVICE_API_KEY);
  http.setTimeout(HTTP_TIMEOUT_MS);

  int statusCode = http.GET();
  if (statusCode == 200) {
    String payload = http.getString();
    for (int index = 0; index < RELAY_COUNT; index++) {
      if (RELAYS[index].key[0] == '\0') continue;
      relayStates[index] = parseControlState(payload, RELAYS[index].key, relayStates[index]);
    }
    applyRelays();
  } else {
    Serial.print("Control request failed. HTTP status: ");
    Serial.println(statusCode);
  }

  http.end();
}

// ===================== Wi-Fi =====================
// One attempt at a time, retried every WIFI_RETRY_MS, so the loop never blocks.
void beginWiFi() {
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  lastWifiAttemptAt = millis();
  Serial.println("Connecting to Wi-Fi...");
}

void maintainWiFi() {
  if (WiFi.status() == WL_CONNECTED) {
    if (!wifiConnected) {
      wifiConnected = true;
      Serial.print("Wi-Fi connected. ESP32 address: ");
      Serial.println(WiFi.localIP());
    }
    return;
  }

  if (wifiConnected) {
    wifiConnected = false;
    Serial.println("Wi-Fi lost. Relays hold their last state while reconnecting.");
  }

  unsigned long now = millis();
  if (now - lastWifiAttemptAt >= WIFI_RETRY_MS) {
    lastWifiAttemptAt = now;
    Serial.println("Retrying Wi-Fi...");
    WiFi.disconnect();
    WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  }
}

// ===================== Sensors =====================
// Tells the Uno which lamp to keep off when a probe has no usable value.
void reportProbeToUno(bool ok, const char* ledCommand) {
  if (!ok) {
    UnoSerial.println(ledCommand);
  }
}

void addField(String& body, bool& first, const char* key, float value, int decimals) {
  if (!first) body += ",";
  body += "\"";
  body += key;
  body += "\":";
  body += String(value, decimals);
  first = false;
}

void postReadings() {
  // Water temperature from the DS18B20.
  sensors.requestTemperatures();
  float tempC = sensors.getTempCByIndex(0);
  bool tempOk = tempC > -50.0 && tempC < 100.0;

  // Water level from the HC-SR04, in cm. No echo returns 0.
  digitalWrite(TRIG_PIN, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG_PIN, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);
  unsigned long echoUs = pulseIn(ECHO_PIN, HIGH, 30000);
  float levelCm = echoUs * 0.0343 / 2.0;
  bool levelOk = echoUs > 0 && levelCm >= 2.0 && levelCm <= 400.0;

  // Analog probes on the ADS1115, gain 2/3 so the input range is 0 to 6.144 V.
  float voltagePH = ads.computeVolts(ads.readADC_SingleEnded(0));
  float voltageNH3 = ads.computeVolts(ads.readADC_SingleEnded(1));
  float voltageTDS = ads.computeVolts(ads.readADC_SingleEnded(2));
  float voltageTurb = ads.computeVolts(ads.readADC_SingleEnded(3));

  float slope = (8.0 - 4.0) / (PH_VOLTS_AT_8 - PH_VOLTS_AT_4);
  float phValue = 4.0 + (slope * (voltagePH - PH_VOLTS_AT_4));
  bool phOk = voltagePH > 0.1 && voltagePH < 4.0 && phValue > 0.0 && phValue < 14.0;

  float ammoniaValue = voltageNH3 * AMMONIA_MG_PER_L_PER_VOLT;
  bool ammoniaOk = voltageNH3 > 0.01 && ammoniaValue >= 0.0 && ammoniaValue < 100.0;

  float tdsValue = (133.42 * pow(voltageTDS, 3) - 255.86 * pow(voltageTDS, 2) + 857.39 * voltageTDS) * 0.5;
  bool tdsOk = voltageTDS > 0.01 && tdsValue >= 0.0 && tdsValue < 100000.0;

  // The backend keeps turbidity as volts, in the range 0 to 5.
  bool turbOk = voltageTurb > 0.01 && voltageTurb < 5.0;

  // Feed hopper weight, in kg. The column stores kg, the load cell gives grams.
  float feedKg = 0.0;
  bool feedOk = false;
  if (scale.is_ready()) {
    float grams = scale.get_units(5);
    if (fabs(grams) < 2.0) grams = 0.0;  // the empty hopper is 0
    feedKg = grams / 1000.0;
    feedOk = feedKg >= 0.0 && feedKg < 1000.0;
  }

  reportProbeToUno(tempOk, "LED_TEMP_OFF");
  reportProbeToUno(phOk, "LED_PH_OFF");
  reportProbeToUno(ammoniaOk, "LED_AMMONIA_OFF");
  reportProbeToUno(levelOk, "LED_FLOAT_OFF");
  reportProbeToUno(tdsOk, "LED_TDS_OFF");
  reportProbeToUno(turbOk, "LED_TURBIDITY_OFF");

  // Only usable values are sent. The backend stores a missing key as NULL.
  String body = "{";
  bool first = true;
  if (tempOk) addField(body, first, "temperature", tempC, 1);
  if (levelOk) addField(body, first, "water_level", levelCm, 0);
  if (phOk) addField(body, first, "ph_level", phValue, 2);
  if (ammoniaOk) addField(body, first, "ammonia_level", ammoniaValue, 2);
  if (tdsOk) addField(body, first, "tds_ppm", tdsValue, 2);
  if (turbOk) addField(body, first, "turbidity_voltage", voltageTurb, 2);
  if (feedOk) addField(body, first, "feed_weight", feedKg, 2);
  body += "}";

  if (first) {
    Serial.println("No usable probe value; nothing posted.");
    return;
  }

  Serial.print("Posting: ");
  Serial.println(body);

  HTTPClient http;
  http.begin(String(BACKEND_URL) + "/api/sensors/readings");
  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-device-key", DEVICE_API_KEY);
  http.setTimeout(HTTP_TIMEOUT_MS);

  int statusCode = http.POST(body);
  if (statusCode == 201) {
    Serial.println("Readings stored.");
  } else {
    Serial.print("Reading post failed. HTTP status: ");
    Serial.print(statusCode);
    Serial.print(" ");
    Serial.println(http.getString());
  }

  http.end();
}

// ===================== Uno buttons =====================
// The dashboard state replaces a button toggle at the next poll.
void handleUnoButtons() {
  if (UnoSerial.available() <= 0) return;

  String cmd = UnoSerial.readStringUntil('\n');
  cmd.trim();

  if (cmd == "BTN_INLET") relayStates[0] = !relayStates[0];
  if (cmd == "BTN_OUTLET") relayStates[1] = !relayStates[1];
  if (cmd == "BTN_PERISTALTIC") relayStates[2] = !relayStates[2];
  if (cmd == "BTN_FANS") relayStates[3] = !relayStates[3];
  if (cmd.startsWith("BTN_")) applyRelays();
}

// ===================== Setup and loop =====================
void setup() {
  Serial.begin(115200);
  UnoSerial.begin(9600, SERIAL_8N1, 18, 15);

  for (int index = 0; index < RELAY_COUNT; index++) {
    pinMode(RELAYS[index].pin, OUTPUT);
  }
  applyRelays();

  sensors.begin();
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);

  if (!ads.begin()) {
    Serial.println("ADS1115 not found. Check SDA 21 and SCL 22.");
  }
  ads.setGain(GAIN_TWOTHIRDS);

  scale.begin(LOADCELL_DOUT_PIN, LOADCELL_SCK_PIN);
  scale.set_scale(LOAD_CELL_COUNTS_PER_GRAM);
  delay(1000);
  scale.tare();

  beginWiFi();
}

void loop() {
  maintainWiFi();

  unsigned long now = millis();

  // Network calls only run while connected. The next poll and post fire as soon
  // as the link comes back.
  if (WiFi.status() == WL_CONNECTED && now - lastPollAt >= POLL_INTERVAL_MS) {
    lastPollAt = now;
    pollControls();
  }

  handleUnoButtons();

  if (WiFi.status() == WL_CONNECTED && now - lastPostAt >= POST_INTERVAL_MS) {
    lastPostAt = now;
    postReadings();
  }
}
