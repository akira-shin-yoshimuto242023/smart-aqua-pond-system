#include <WiFi.h>
#include <HTTPClient.h>

// Enter the Wi-Fi network used by both the ESP32 and the computer running the backend.
const char* WIFI_SSID = "YOUR_WIFI_NAME";
const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";

// Use the backend computer's LAN address, not localhost.
// Example: http://192.168.1.20:5000/api/controls/device
const char* CONTROLS_URL = "http://YOUR_BACKEND_IP:5000/api/controls/device";

// Copy DEVICE_API_KEY from backend/.env into this string.
const char* DEVICE_API_KEY = "COPY_DEVICE_API_KEY_FROM_backend_env";

// Change these GPIO numbers to match the relay shield or relay board wiring.
const char* CONTROL_KEYS[4] = {
  "inlet_pump",
  "outlet_pump",
  "fans",
  "peristaltic_actuator"
};
const int RELAY_PINS[4] = {26, 27, 14, 12};

// Most relay modules are active-low. Set to false if IN1/IN2/IN3/IN4 turn on with HIGH.
const bool RELAY_ACTIVE_LOW = true;
const unsigned long POLL_INTERVAL_MS = 1000;

bool relayStates[4] = {false, false, false, false};
unsigned long lastPollAt = 0;

void applyRelays() {
  for (int index = 0; index < 4; index++) {
    digitalWrite(RELAY_PINS[index], (relayStates[index] ^ RELAY_ACTIVE_LOW) ? HIGH : LOW);
  }
}

void connectWiFi() {
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.print("Connecting to Wi-Fi");

  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }

  Serial.print("\nConnected. ESP32 address: ");
  Serial.println(WiFi.localIP());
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
  http.begin(CONTROLS_URL);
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

  connectWiFi();
  pollControls();
}

void loop() {
  if (WiFi.status() != WL_CONNECTED) {
    connectWiFi();
  }

  if (millis() - lastPollAt >= POLL_INTERVAL_MS) {
    lastPollAt = millis();
    pollControls();
  }
}
