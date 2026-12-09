#include <WiFi.h>
#include <HTTPClient.h>
#include <math.h>

// ===================== Network =====================
// Wi-Fi credentials and backend address used by both the relay poll and the readings post.
// Enter the Wi-Fi network used by both the ESP32 and the computer running the backend.
const char* WIFI_SSID = "YOUR_WIFI_NAME";
const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";

// The backend computer's LAN address, with no trailing slash.
// Example: http://192.168.1.20:5000
const char* BACKEND_URL = "http://192.168.1.42:5000";

// Device key lives in device_secrets.h, which is untracked and generated from backend/.env.
#include "device_secrets.h"

// ===================== Relay outputs =====================
// Maps the four backend device keys to GPIO pins and applies the polled states.
// Change these GPIO numbers to match the relay shield or relay board wiring.
const char* CONTROL_KEYS[4] = {
  "inlet_pump",
  "outlet_pump",
  "fans",
  "peristaltic_actuator"
};
const int RELAY_PINS[4] = {26, 27, 14, 12};

// Most relay modules are active-low. Set to false if IN1..IN4 turn on with HIGH.
const bool RELAY_ACTIVE_LOW = true;
const unsigned long POLL_INTERVAL_MS = 1000;

// ===================== Sensor probes =====================
// Which probes are wired, how each one is read, and how often raw values are posted.
// Enable the libraries your board uses. Probes whose library is off are skipped.
#define USE_DS18B20 0  // set to 1 after installing OneWire and DallasTemperature
#define USE_HX711 0    // set to 1 after installing the HX711 library

#if USE_DS18B20
#include <OneWire.h>
#include <DallasTemperature.h>
#endif
#if USE_HX711
#include "HX711.h"
#endif

enum ProbeType {
  PROBE_OFF,
  PROBE_ANALOG,
  PROBE_DS18B20,
  PROBE_HX711
};

struct ProbeConfig {
  const char* key;  // must match a sensor key the backend stores
  ProbeType type;
  int pin;          // signal pin, or load-cell data pin for HX711
  int clockPin;     // HX711 clock pin, -1 for every other type
  float scale;      // value = raw * scale + offset
  float offset;
};

// Only probes listed here are read and posted. Use PROBE_OFF for anything that
// is not wired. Analog probes must use ADC1 pins (32-39); ADC2 cannot be read
// while Wi-Fi is on.
//
// scale and offset turn raw counts into the unit of the backend column.
// The values below are starting points for testing. Replace them with numbers
// measured with your own probes in the pond water.
ProbeConfig PROBES[] = {
  { "temperature",     PROBE_DS18B20, 4,  -1, 1.0,       0.0 },
  // pH probe: 12-bit ADC on 3.3 V, 2.5 V at pH 7, 0.18 V per pH unit.
  { "ph_level",        PROBE_ANALOG,  34, -1, -0.004477, 20.89 },
  // Ammonia probe: 0 to 4095 counts mapped to 0 to 5 mg/L.
  { "ammonia_level",   PROBE_ANALOG,  35, -1, 0.001221,  0.0 },
  // Load cell: kg per HX711 count. Read the value from a known weight.
  { "feed_weight",     PROBE_HX711,   32, 33, 0.0001,    0.0 },
};

const int PROBE_COUNT = sizeof(PROBES) / sizeof(PROBES[0]);
const unsigned long READING_INTERVAL_MS = 30000;
const int ANALOG_SAMPLES = 8;

bool relayStates[4] = {false, false, false, false};
bool wifiConnected = false;
unsigned long lastPollAt = 0;
unsigned long lastReadingAt = 0;
unsigned long lastWifiAttemptAt = 0;
const unsigned long WIFI_RETRY_MS = 5000;

void applyRelays() {
  for (int index = 0; index < 4; index++) {
    digitalWrite(RELAY_PINS[index], (relayStates[index] ^ RELAY_ACTIVE_LOW) ? HIGH : LOW);
  }
}

// Keeps Wi-Fi up without blocking the loop: one attempt at a time, retried every
// WIFI_RETRY_MS, so relay polling and reading posts resume after a router drop.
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

// The backend stores each value as sent, so every probe must report the unit
// of its column (C, pH, mg/L, kg). readProbe() applies each probe's scale and
// offset, which turn raw ADC and HX711 counts into those units.
void prepareProbes() {
  analogReadResolution(12);

  for (int index = 0; index < PROBE_COUNT; index++) {
    ProbeConfig &probe = PROBES[index];

#if !USE_DS18B20
    if (probe.type == PROBE_DS18B20) {
      Serial.printf("Probe %s skipped: set USE_DS18B20 to 1 and install OneWire + DallasTemperature.\n", probe.key);
      probe.type = PROBE_OFF;
    }
#endif
#if !USE_HX711
    if (probe.type == PROBE_HX711) {
      Serial.printf("Probe %s skipped: set USE_HX711 to 1 and install the HX711 library.\n", probe.key);
      probe.type = PROBE_OFF;
    }
#endif

    if (probe.type == PROBE_ANALOG) {
      analogSetPinAttenuation(probe.pin, ADC_11db);
    }

    if (probe.type != PROBE_OFF) {
      Serial.printf("Probe %s ready on pin %d.\n", probe.key, probe.pin);
    }
  }
}

bool readProbe(ProbeConfig &probe, String &formatted) {
  switch (probe.type) {
    case PROBE_ANALOG: {
      long total = 0;
      for (int sample = 0; sample < ANALOG_SAMPLES; sample++) {
        total += analogRead(probe.pin);
        delay(2);
      }
      float raw = (float)total / ANALOG_SAMPLES;
      formatted = String(raw * probe.scale + probe.offset, 2);
      return true;
    }

#if USE_DS18B20
    case PROBE_DS18B20: {
      OneWire wire(probe.pin);
      DallasTemperature sensor(&wire);
      sensor.begin();
      sensor.requestTemperatures();
      float celsius = sensor.getTempCByIndex(0);
      if (isnan(celsius) || celsius <= -100) return false;
      formatted = String(celsius, 2);
      return true;
    }
#endif

#if USE_HX711
    case PROBE_HX711: {
      HX711 scale;
      scale.begin(probe.pin, probe.clockPin);
      if (!scale.is_ready()) return false;
      formatted = String(scale.read_average(5) * probe.scale + probe.offset, 2);
      return true;
    }
#endif

    default:
      return false;
  }
}

void postReadings() {
  String body = "{";
  int sent = 0;

  for (int index = 0; index < PROBE_COUNT; index++) {
    if (PROBES[index].type == PROBE_OFF) continue;

    String value;
    if (!readProbe(PROBES[index], value)) {
      Serial.printf("Probe %s could not be read.\n", PROBES[index].key);
      continue;
    }

    if (sent > 0) body += ",";
    body += "\"";
    body += PROBES[index].key;
    body += "\":";
    body += value;
    sent++;
  }

  if (sent == 0) {
    Serial.println("No wired probe produced a reading; nothing posted.");
    return;
  }
  body += "}";

  HTTPClient http;
  http.begin(String(BACKEND_URL) + "/api/sensors/readings");
  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-device-key", DEVICE_API_KEY);
  http.setTimeout(5000);

  int statusCode = http.POST(body);
  if (statusCode == 201) {
    Serial.print("Readings posted: ");
    Serial.println(body);
  } else {
    Serial.print("Reading post failed. HTTP status: ");
    Serial.print(statusCode);
    Serial.print(" ");
    Serial.println(http.getString());
  }

  http.end();
}

bool parseControlState(const String& payload, const char* controlKey, bool previousState) {
  String keyMarker = String("\"device_key\":\"") + controlKey + "\"";
  int keyPosition = payload.indexOf(keyMarker);
  if (keyPosition < 0) return previousState;

  int statePosition = payload.indexOf("\"is_on\":", keyPosition);
  if (statePosition < 0) return previousState;

  int valueStart = statePosition + 8;
  int valueEnd = valueStart + 5;
  if (valueEnd > payload.length()) valueEnd = payload.length();

  return payload.substring(valueStart, valueEnd).indexOf("true") >= 0;
}

void pollControls() {
  HTTPClient http;
  http.begin(String(BACKEND_URL) + "/api/controls/device");
  http.addHeader("x-device-key", DEVICE_API_KEY);
  http.setTimeout(5000);

  int statusCode = http.GET();
  if (statusCode == 200) {
    String payload = http.getString();
    for (int index = 0; index < 4; index++) {
      relayStates[index] = parseControlState(payload, CONTROL_KEYS[index], relayStates[index]);
    }
    applyRelays();
    Serial.println("Relay states synchronized with Smart Aqua backend.");
  } else {
    Serial.print("Control request failed. HTTP status: ");
    Serial.println(statusCode);
  }

  http.end();
}

void setup() {
  Serial.begin(115200);

  for (int index = 0; index < 4; index++) {
    pinMode(RELAY_PINS[index], OUTPUT);
  }
  applyRelays();

  prepareProbes();
  beginWiFi();
}

void loop() {
  maintainWiFi();

  // Network calls only run while connected; the next poll and post fire as soon
  // as the link comes back.
  if (WiFi.status() != WL_CONNECTED) {
    return;
  }

  unsigned long now = millis();

  if (now - lastPollAt >= POLL_INTERVAL_MS) {
    lastPollAt = now;
    pollControls();
  }

  if (now - lastReadingAt >= READING_INTERVAL_MS) {
    lastReadingAt = now;
    postReadings();
  }
}
