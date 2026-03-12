#include <WiFi.h>
#include <HTTPClient.h>
#include <WiFiClientSecure.h>
#include <Wire.h>
#include <math.h>
#include <VL53L1X.h>

static const char* WIFI_SSID = "NAMA_WIFI_ANDA";
static const char* WIFI_PASS = "PASSWORD_WIFI_ANDA";
static const char* SERVER_URL = "https://orionversapro.vercel.app/sungai/api/ews/push";
static const char* DEVICE_ID = "EWS-VL53-MPU-001";

static const int I2C_SDA_PIN = 21;
static const int I2C_SCL_PIN = 22;

static const int RELAY_PIN = 25;
static const int RELAY_ACTIVE_LEVEL = LOW;

static const uint8_t MPU6050_ADDR = 0x68;

static const uint32_t LOOP_INTERVAL_MS = 250;
static const uint32_t POST_INTERVAL_MS = 5000;

static const float SENSOR_TO_BOTTOM_CM = 200.0f;
static const float WATER_ALARM_DISTANCE_CM = 20.0f;

static const float VIBRATION_HARD_G = 0.35f;
static const uint32_t VIBRATION_HOLD_MS = 5000;
static const float TILT_DEG_SCALE = 1.0f;

static const float MPU_ACCEL_LSB_PER_G = 16384.0f;

VL53L1X tof;

static uint32_t lastLoopMs = 0;
static uint32_t lastPostMs = 0;

static float lastAccelMagG = 1.0f;
static float vibEmaG = 0.0f;
static const float VIB_EMA_ALPHA = 0.15f;

static uint32_t vibrationLatchUntilMs = 0;

static void relaySet(bool closed) {
  const int level = closed ? RELAY_ACTIVE_LEVEL : (RELAY_ACTIVE_LEVEL == LOW ? HIGH : LOW);
  digitalWrite(RELAY_PIN, level);
}

static void mpuWrite(uint8_t reg, uint8_t val) {
  Wire.beginTransmission(MPU6050_ADDR);
  Wire.write(reg);
  Wire.write(val);
  Wire.endTransmission(true);
}

static bool mpuReadRaw(int16_t& ax, int16_t& ay, int16_t& az, int16_t& gx, int16_t& gy, int16_t& gz) {
  Wire.beginTransmission(MPU6050_ADDR);
  Wire.write(0x3B);
  if (Wire.endTransmission(false) != 0) return false;
  const uint8_t toRead = 14;
  uint8_t got = Wire.requestFrom(MPU6050_ADDR, toRead, true);
  if (got != toRead) return false;

  ax = (int16_t)((Wire.read() << 8) | Wire.read());
  ay = (int16_t)((Wire.read() << 8) | Wire.read());
  az = (int16_t)((Wire.read() << 8) | Wire.read());
  Wire.read();
  Wire.read();
  gx = (int16_t)((Wire.read() << 8) | Wire.read());
  gy = (int16_t)((Wire.read() << 8) | Wire.read());
  gz = (int16_t)((Wire.read() << 8) | Wire.read());
  return true;
}

static float clampf(float v, float lo, float hi) {
  if (v < lo) return lo;
  if (v > hi) return hi;
  return v;
}

static float rad2deg(float r) {
  return r * 57.29577951308232f;
}

static float computeTiltDeg(float axG, float ayG, float azG) {
  const float pitch = rad2deg(atan2f(axG, sqrtf(ayG * ayG + azG * azG)));
  const float roll = rad2deg(atan2f(ayG, sqrtf(axG * axG + azG * azG)));
  const float tilt = fmaxf(fabsf(pitch), fabsf(roll));
  return tilt * TILT_DEG_SCALE;
}

static float computeWaterCmFromDistance(float distanceCm) {
  if (!isfinite(distanceCm)) return NAN;
  const float water = SENSOR_TO_BOTTOM_CM - distanceCm;
  return clampf(water, 0.0f, SENSOR_TO_BOTTOM_CM);
}

static bool wifiEnsureConnected() {
  if (WiFi.status() == WL_CONNECTED) return true;
  WiFi.disconnect(true);
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  const uint32_t start = millis();
  while (WiFi.status() != WL_CONNECTED && (millis() - start) < 15000) {
    delay(250);
  }
  return WiFi.status() == WL_CONNECTED;
}

static void postToServer(const String& payload) {
  if (!wifiEnsureConnected()) return;
  WiFiClientSecure client;
  client.setInsecure();
  HTTPClient http;
  http.begin(client, SERVER_URL);
  http.addHeader("Content-Type", "application/json");
  http.POST(payload);
  http.end();
}

void setup() {
  Serial.begin(115200);

  pinMode(RELAY_PIN, OUTPUT);
  relaySet(false);

  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);

  Wire.begin(I2C_SDA_PIN, I2C_SCL_PIN);
  Wire.setClock(400000);

  mpuWrite(0x6B, 0x00);
  mpuWrite(0x1C, 0x00);
  mpuWrite(0x1B, 0x00);

  tof.setTimeout(500);
  if (!tof.init()) {
    while (true) {
      delay(1000);
    }
  }
  tof.setDistanceMode(VL53L1X::Long);
  tof.setMeasurementTimingBudget(50000);
  tof.startContinuous(50);

  lastLoopMs = millis();
  lastPostMs = millis();
}

void loop() {
  const uint32_t now = millis();
  if (now - lastLoopMs < LOOP_INTERVAL_MS) return;
  lastLoopMs = now;

  float distanceCm = NAN;
  if (tof.dataReady()) {
    uint16_t mm = tof.read();
    if (!tof.timeoutOccurred() && mm > 0) distanceCm = mm / 10.0f;
  }

  int16_t axRaw = 0, ayRaw = 0, azRaw = 0, gxRaw = 0, gyRaw = 0, gzRaw = 0;
  const bool mpuOk = mpuReadRaw(axRaw, ayRaw, azRaw, gxRaw, gyRaw, gzRaw);

  float tiltDeg = NAN;
  float vibrationG = NAN;
  float accelMagG = lastAccelMagG;
  if (mpuOk) {
    const float axG = ((float)axRaw) / MPU_ACCEL_LSB_PER_G;
    const float ayG = ((float)ayRaw) / MPU_ACCEL_LSB_PER_G;
    const float azG = ((float)azRaw) / MPU_ACCEL_LSB_PER_G;
    accelMagG = sqrtf(axG * axG + ayG * ayG + azG * azG);
    tiltDeg = computeTiltDeg(axG, ayG, azG);
    const float jerk = fabsf(accelMagG - lastAccelMagG);
    vibEmaG = (VIB_EMA_ALPHA * jerk) + ((1.0f - VIB_EMA_ALPHA) * vibEmaG);
    vibrationG = vibEmaG;
    lastAccelMagG = accelMagG;
    if (vibEmaG >= VIBRATION_HARD_G) vibrationLatchUntilMs = now + VIBRATION_HOLD_MS;
  }

  const bool waterAlarm = isfinite(distanceCm) && (distanceCm <= WATER_ALARM_DISTANCE_CM);
  const bool vibrationAlarm = (int32_t)(vibrationLatchUntilMs - now) > 0;
  relaySet(waterAlarm || vibrationAlarm);

  if (now - lastPostMs >= POST_INTERVAL_MS) {
    lastPostMs = now;

    const float waterCm = isfinite(distanceCm) ? computeWaterCmFromDistance(distanceCm) : NAN;
    const int wifiRssi = (WiFi.status() == WL_CONNECTED) ? WiFi.RSSI() : 0;

    String payload;
    payload.reserve(320);
    payload += "{";
    payload += "\"id\":\"";
    payload += DEVICE_ID;
    payload += "\",";
    payload += "\"type\":\"flood\",";
    payload += "\"value\":";
    payload += (isfinite(waterCm) ? String(waterCm, 1) : String(0));
    payload += ",";
    payload += "\"sensors\":{";
    payload += "\"waterCm\":";
    payload += (isfinite(waterCm) ? String(waterCm, 1) : String("null"));
    payload += ",";
    payload += "\"distanceCm\":";
    payload += (isfinite(distanceCm) ? String(distanceCm, 1) : String("null"));
    payload += ",";
    payload += "\"tiltDeg\":";
    payload += (isfinite(tiltDeg) ? String(tiltDeg, 1) : String("null"));
    payload += ",";
    payload += "\"vibration\":";
    payload += (isfinite(vibrationG) ? String(vibrationG, 3) : String("null"));
    payload += ",";
    payload += "\"relayClosed\":";
    payload += (waterAlarm || vibrationAlarm) ? "true" : "false";
    payload += "},";
    payload += "\"battery\":100,";
    payload += "\"wifi\":";
    payload += String(wifiRssi);
    payload += "}";

    postToServer(payload);
  }
}
