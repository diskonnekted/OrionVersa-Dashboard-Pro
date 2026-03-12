#include <WiFi.h>
#include <HTTPClient.h>
#include <TinyGPSPlus.h>

const char* WIFI_SSID = "BARU";
const char* WIFI_PASS = "12345678";
const char* SERVER_URL = "http://192.168.1.10:3000/sungai/api/ews/push";
const char* DEVICE_ID = "EWS-LS-GPS-001";

static const int LED_PIN = 2;

static const int GPS_RX_PIN = 16;
static const int GPS_TX_PIN = 17;
static const uint32_t GPS_BAUD = 9600;

static const uint32_t SEND_INTERVAL_MS = 5000;
static const uint32_t FIX_TIMEOUT_MS = 15000;

static const int MIN_SATS = 6;
static const float MAX_HDOP = 2.5f;

static const int BASELINE_SAMPLES = 20;
static const float DISPLACEMENT_ALERT_M = 5.0f;
static const int ALERT_CONSECUTIVE = 3;
static const float EMA_ALPHA = 0.2f;

TinyGPSPlus gps;
HardwareSerial GPSSerial(2);

bool baselineReady = false;
double baselineLatSum = 0.0;
double baselineLonSum = 0.0;
int baselineCount = 0;
double baselineLat = 0.0;
double baselineLon = 0.0;

bool hasLastFix = false;
double lastLat = 0.0;
double lastLon = 0.0;
uint32_t lastFixMs = 0;

float emaDisplacementM = 0.0f;
int alertCounter = 0;
bool alertActive = false;

uint32_t lastSendMs = 0;
float lastHdop = 99.0f;
int lastSats = 0;
float lastSpeedMps = 0.0f;
float lastDisplacementM = 0.0f;
float lastStepM = 0.0f;
bool lastFixOk = false;

static String twoDigits(int v) {
  if (v < 10) return "0" + String(v);
  return String(v);
}

static String buildUtcIso8601Z() {
  if (!gps.date.isValid() || !gps.time.isValid()) return "";
  const int year = gps.date.year();
  const int month = gps.date.month();
  const int day = gps.date.day();
  const int hour = gps.time.hour();
  const int minute = gps.time.minute();
  const int second = gps.time.second();
  return String(year) + "-" + twoDigits(month) + "-" + twoDigits(day) + "T" + twoDigits(hour) + ":" + twoDigits(minute) + ":" + twoDigits(second) + "Z";
}

static bool isGoodFix() {
  if (!gps.location.isValid()) return false;
  if (!gps.satellites.isValid()) return false;
  if (!gps.hdop.isValid()) return false;
  if (gps.satellites.value() < MIN_SATS) return false;
  if (gps.hdop.hdop() > MAX_HDOP) return false;
  return true;
}

static void ensureWifi() {
  if (WiFi.status() == WL_CONNECTED) return;

  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);

  uint32_t start = millis();
  while (WiFi.status() != WL_CONNECTED && (millis() - start) < 15000) {
    digitalWrite(LED_PIN, !digitalRead(LED_PIN));
    delay(250);
  }
  digitalWrite(LED_PIN, WiFi.status() == WL_CONNECTED ? HIGH : LOW);
}

static void pushToServer(double lat, double lon, float hdop, int sats, float speedMps, float displacementM, float stepM, bool fixOk) {
  if (WiFi.status() != WL_CONNECTED) return;

  HTTPClient http;
  http.begin(SERVER_URL);
  http.addHeader("Content-Type", "application/json");

  String payload = "{";
  payload += "\"id\":\"" + String(DEVICE_ID) + "\",";
  payload += "\"type\":\"landslide\",";
  payload += "\"value\":" + String(emaDisplacementM, 2) + ",";
  payload += "\"sensors\":{";
  payload += "\"fix\":" + String(fixOk ? 1 : 0);
  if (fixOk) {
    payload += ",\"lat\":" + String(lat, 6);
    payload += ",\"lon\":" + String(lon, 6);
    payload += ",\"hdop\":" + String(hdop, 2);
    payload += ",\"sats\":" + String(sats);
    payload += ",\"spd_mps\":" + String(speedMps, 2);
    payload += ",\"disp_m\":" + String(displacementM, 2);
    payload += ",\"ema_disp_m\":" + String(emaDisplacementM, 2);
    payload += ",\"step_m\":" + String(stepM, 2);
    payload += ",\"alert\":" + String(alertActive ? 1 : 0);
    const String utc = buildUtcIso8601Z();
    if (utc.length() > 0) payload += ",\"utc\":\"" + utc + "\"";
  }
  payload += "},";
  payload += "\"battery\":100,";
  payload += "\"wifi\":" + String(WiFi.RSSI());
  payload += "}";

  int code = http.POST(payload);
  if (code > 0) {
    Serial.print("POST ");
    Serial.print(code);
    Serial.print(" ");
    Serial.println(http.getString());
  } else {
    Serial.print("POST error ");
    Serial.println(code);
  }
  http.end();
}

void setup() {
  pinMode(LED_PIN, OUTPUT);
  digitalWrite(LED_PIN, LOW);

  Serial.begin(115200);
  GPSSerial.begin(GPS_BAUD, SERIAL_8N1, GPS_RX_PIN, GPS_TX_PIN);

  ensureWifi();

  Serial.println();
  Serial.print("WiFi: ");
  Serial.println(WiFi.status() == WL_CONNECTED ? WiFi.localIP() : IPAddress(0, 0, 0, 0));
  Serial.print("Server: ");
  Serial.println(SERVER_URL);
  Serial.print("Device: ");
  Serial.println(DEVICE_ID);
}

void loop() {
  while (GPSSerial.available() > 0) {
    gps.encode(GPSSerial.read());
  }

  if (gps.location.isUpdated()) {
    if (!isGoodFix()) {
      lastFixOk = false;
    } else {
      const double lat = gps.location.lat();
      const double lon = gps.location.lng();

    if (!baselineReady) {
      baselineLatSum += lat;
      baselineLonSum += lon;
      baselineCount += 1;
      if (baselineCount >= BASELINE_SAMPLES) {
        baselineLat = baselineLatSum / baselineCount;
        baselineLon = baselineLonSum / baselineCount;
        baselineReady = true;
      }
    }

    float displacementM = 0.0f;
    if (baselineReady) {
      displacementM = (float)TinyGPSPlus::distanceBetween(lat, lon, baselineLat, baselineLon);
      if (emaDisplacementM <= 0.0001f) emaDisplacementM = displacementM;
      else emaDisplacementM = EMA_ALPHA * displacementM + (1.0f - EMA_ALPHA) * emaDisplacementM;

      if (emaDisplacementM >= DISPLACEMENT_ALERT_M) alertCounter += 1;
      else alertCounter = 0;
      alertActive = alertCounter >= ALERT_CONSECUTIVE;
    }

    float stepM = 0.0f;
    if (hasLastFix) {
      stepM = (float)TinyGPSPlus::distanceBetween(lat, lon, lastLat, lastLon);
    }

    hasLastFix = true;
    lastLat = lat;
    lastLon = lon;
    lastFixMs = millis();
    lastHdop = gps.hdop.isValid() ? gps.hdop.hdop() : 99.0f;
    lastSats = gps.satellites.isValid() ? (int)gps.satellites.value() : 0;
    lastSpeedMps = gps.speed.isValid() ? gps.speed.mps() : 0.0f;
    lastDisplacementM = displacementM;
    lastStepM = stepM;
    lastFixOk = true;

    Serial.print("GPS ");
    Serial.print(String(lat, 6));
    Serial.print(", ");
    Serial.print(String(lon, 6));
    Serial.print(" hdop=");
    Serial.print(gps.hdop.hdop(), 2);
    Serial.print(" sats=");
    Serial.print(gps.satellites.value());
    if (baselineReady) {
      Serial.print(" disp=");
      Serial.print(displacementM, 2);
      Serial.print(" ema=");
      Serial.print(emaDisplacementM, 2);
      Serial.print(" alert=");
      Serial.print(alertActive ? 1 : 0);
    }
      Serial.println();
    }
  }

  const uint32_t now = millis();
  if ((now - lastSendMs) >= SEND_INTERVAL_MS) {
    lastSendMs = now;
    ensureWifi();

    const bool recent = hasLastFix && (now - lastFixMs) <= FIX_TIMEOUT_MS;
    if (!recent) lastFixOk = false;
    const bool fixOk = recent && lastFixOk;
    if (fixOk) pushToServer(lastLat, lastLon, lastHdop, lastSats, lastSpeedMps, lastDisplacementM, lastStepM, true);
    else pushToServer(0.0, 0.0, 99.0f, 0, 0.0f, 0.0f, 0.0f, false);

    if (alertActive) digitalWrite(LED_PIN, !digitalRead(LED_PIN));
    else digitalWrite(LED_PIN, WiFi.status() == WL_CONNECTED ? HIGH : LOW);
  }
}

