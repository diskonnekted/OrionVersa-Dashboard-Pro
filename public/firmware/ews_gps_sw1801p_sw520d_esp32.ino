#include <WiFi.h>
#include <HTTPClient.h>
#include <WiFiClientSecure.h>
#include <TinyGPSPlus.h>

static const char* WIFI_SSID = "YOUR_WIFI";
static const char* WIFI_PASS = "YOUR_PASSWORD";
static const char* SERVER_URL = "http://YOUR_SERVER:3000/sungai/api/ews/push";
static const char* DEVICE_ID = "EWS-GPS-VIB-TILT-001";

static const int GPS_RX_PIN = 16;
static const int GPS_TX_PIN = 17;
static const uint32_t GPS_BAUD = 9600;

static const int VIBRATION_PIN = 27;
static const int TILT_A_PIN = 32;
static const int TILT_B_PIN = 33;

static const bool SERIAL_DEBUG = true;
static const uint32_t LOOP_INTERVAL_MS = 50;
static const uint32_t POST_INTERVAL_MS = 5000;
static const uint32_t VIB_WINDOW_MS = 1000;

static const float VIB_EMA_ALPHA = 0.20f;
static const float VIB_COUNT_TO_SCORE = 2.5f;
static const float TILT_SCORE_PER_CHANNEL = 30.0f;
static const float SCORE_MAX = 90.0f;

static volatile uint32_t vibPulseCount = 0;

static uint32_t lastLoopMs = 0;
static uint32_t lastPostMs = 0;
static uint32_t lastSentMs = 0;
static float lastSentScore = NAN;
static float lastSentVib = NAN;
static bool lastSentTiltA = false;
static bool lastSentTiltB = false;
static uint32_t vibWindowStartMs = 0;
static uint32_t vibWindowCount = 0;
static float vibEma = 0.0f;

static TinyGPSPlus gps;

static void IRAM_ATTR vibIsr() {
  vibPulseCount++;
}

static bool wifiEnsureConnected() {
  if (WiFi.status() == WL_CONNECTED) return true;
  WiFi.disconnect(true);
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  const uint32_t start = millis();
  while (WiFi.status() != WL_CONNECTED && (millis() - start) < 15000) delay(250);
  return WiFi.status() == WL_CONNECTED;
}

static void postToServer(const String& payload) {
  if (!wifiEnsureConnected()) return;
  const bool isHttps = String(SERVER_URL).startsWith("https://");
  HTTPClient http;
  if (isHttps) {
    WiFiClientSecure client;
    client.setInsecure();
    http.begin(client, SERVER_URL);
  } else {
    WiFiClient client;
    http.begin(client, SERVER_URL);
  }
  http.addHeader("Content-Type", "application/json");
  http.setTimeout(8000);
  const int code = http.POST(payload);
  if (SERIAL_DEBUG) {
    Serial.print("post: ");
    Serial.print(code);
    Serial.print(" -> ");
    Serial.println(SERVER_URL);
    if (code > 0) {
      const String resp = http.getString();
      if (resp.length()) {
        Serial.print("resp: ");
        Serial.println(resp.substring(0, 160));
      }
    } else {
      Serial.print("err: ");
      Serial.println(http.errorToString(code));
    }
  }
  http.end();
}

static float clampf(float v, float lo, float hi) {
  if (v < lo) return lo;
  if (v > hi) return hi;
  return v;
}

static float computeLandslideScore(bool tiltA, bool tiltB, float vibScore) {
  float tiltScore = 0.0f;
  if (tiltA) tiltScore += TILT_SCORE_PER_CHANNEL;
  if (tiltB) tiltScore += TILT_SCORE_PER_CHANNEL;
  return clampf(tiltScore + vibScore, 0.0f, SCORE_MAX);
}

static float getGpsLat() { return gps.location.isValid() ? gps.location.lat() : NAN; }
static float getGpsLng() { return gps.location.isValid() ? gps.location.lng() : NAN; }
static float getGpsAltM() { return gps.altitude.isValid() ? gps.altitude.meters() : NAN; }
static float getGpsSpeedKmh() { return gps.speed.isValid() ? gps.speed.kmph() : NAN; }
static float getGpsHdop() { return gps.hdop.isValid() ? gps.hdop.hdop() : NAN; }
static int getGpsSats() { return gps.satellites.isValid() ? (int)gps.satellites.value() : -1; }

void setup() {
  Serial.begin(115200);
  delay(300);

  pinMode(VIBRATION_PIN, INPUT_PULLUP);
  pinMode(TILT_A_PIN, INPUT_PULLUP);
  pinMode(TILT_B_PIN, INPUT_PULLUP);
  attachInterrupt(digitalPinToInterrupt(VIBRATION_PIN), vibIsr, FALLING);

  Serial1.begin(GPS_BAUD, SERIAL_8N1, GPS_RX_PIN, GPS_TX_PIN);

  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);

  vibWindowStartMs = millis();
  lastLoopMs = millis();
  lastPostMs = millis();

  if (SERIAL_DEBUG) {
    Serial.println("boot");
    Serial.print("device: ");
    Serial.println(DEVICE_ID);
    Serial.print("server: ");
    Serial.println(SERVER_URL);
  }
}

void loop() {
  const uint32_t now = millis();
  while (Serial1.available()) gps.encode(Serial1.read());

  if (now - lastLoopMs < LOOP_INTERVAL_MS) return;
  lastLoopMs = now;

  const bool tiltA = digitalRead(TILT_A_PIN) == LOW;
  const bool tiltB = digitalRead(TILT_B_PIN) == LOW;

  uint32_t pulses = 0;
  noInterrupts();
  pulses = vibPulseCount;
  vibPulseCount = 0;
  interrupts();

  vibWindowCount += pulses;
  if (now - vibWindowStartMs >= VIB_WINDOW_MS) {
    const float vibScoreNow = clampf((float)vibWindowCount * VIB_COUNT_TO_SCORE, 0.0f, SCORE_MAX);
    vibEma = (VIB_EMA_ALPHA * vibScoreNow) + ((1.0f - VIB_EMA_ALPHA) * vibEma);
    vibWindowCount = 0;
    vibWindowStartMs = now;
  }

  const float landslideScore = computeLandslideScore(tiltA, tiltB, vibEma);
  const int wifiRssi = (WiFi.status() == WL_CONNECTED) ? WiFi.RSSI() : 0;

  if (SERIAL_DEBUG && (now % 1000) < LOOP_INTERVAL_MS) {
    Serial.print("tiltA=");
    Serial.print(tiltA ? 1 : 0);
    Serial.print(" tiltB=");
    Serial.print(tiltB ? 1 : 0);
    Serial.print(" vibScore=");
    Serial.print(vibEma, 1);
    Serial.print(" score=");
    Serial.print(landslideScore, 1);
    Serial.print(" wifi=");
    Serial.println(WiFi.status() == WL_CONNECTED ? "up" : "down");
  }

  if (now - lastPostMs < POST_INTERVAL_MS) return;
  lastPostMs = now;

  const float lat = getGpsLat();
  const float lng = getGpsLng();
  const float altM = getGpsAltM();
  const float speedKmh = getGpsSpeedKmh();
  const float hdop = getGpsHdop();
  const int sats = getGpsSats();

  const bool alert = (landslideScore >= 60.0f) || tiltA || tiltB || (vibEma >= 20.0f);
  bool shouldSend = alert;
  if (!shouldSend && isfinite(lastSentScore) && fabsf(landslideScore - lastSentScore) >= 2.0f) shouldSend = true;
  if (!shouldSend && isfinite(lastSentVib) && fabsf(vibEma - lastSentVib) >= 1.0f) shouldSend = true;
  if (!shouldSend && (tiltA != lastSentTiltA || tiltB != lastSentTiltB)) shouldSend = true;
  if (!shouldSend && (lastSentMs == 0 || (now - lastSentMs) >= 60000)) shouldSend = true;
  if (!shouldSend) return;

  String payload;
  payload.reserve(420);
  payload += "{";
  payload += "\"id\":\"";
  payload += DEVICE_ID;
  payload += "\",";
  payload += "\"type\":\"landslide\",";
  payload += "\"value\":";
  payload += String(landslideScore, 1);
  payload += ",";
  payload += "\"sensors\":{";
  payload += "\"tiltDeg\":";
  payload += String(landslideScore, 1);
  payload += ",";
  payload += "\"tiltA\":";
  payload += tiltA ? "true" : "false";
  payload += ",";
  payload += "\"tiltB\":";
  payload += tiltB ? "true" : "false";
  payload += ",";
  payload += "\"vibration\":";
  payload += String(vibEma, 1);
  payload += ",";
  payload += "\"gps\":{";
  payload += "\"lat\":";
  payload += isfinite(lat) ? String(lat, 6) : String("null");
  payload += ",";
  payload += "\"lng\":";
  payload += isfinite(lng) ? String(lng, 6) : String("null");
  payload += ",";
  payload += "\"altM\":";
  payload += isfinite(altM) ? String(altM, 1) : String("null");
  payload += ",";
  payload += "\"speedKmh\":";
  payload += isfinite(speedKmh) ? String(speedKmh, 1) : String("null");
  payload += ",";
  payload += "\"hdop\":";
  payload += isfinite(hdop) ? String(hdop, 1) : String("null");
  payload += ",";
  payload += "\"sats\":";
  payload += (sats >= 0) ? String(sats) : String("null");
  payload += "}";
  payload += "},";
  payload += "\"battery\":100,";
  payload += "\"wifi\":";
  payload += String(wifiRssi);
  payload += "}";

  postToServer(payload);
  lastSentMs = now;
  lastSentScore = landslideScore;
  lastSentVib = vibEma;
  lastSentTiltA = tiltA;
  lastSentTiltB = tiltB;
}
