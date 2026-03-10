#include <ESP8266WiFi.h>
#include <ESP8266HTTPClient.h>
#include <WiFiClientSecureBearSSL.h>

const char* WIFI_SSID  = "BARU";
const char* WIFI_PASS  = "12345678";
const char* SERVER_URL = "https://orionversapro.vercel.app/sungai/api/ews/push";
const char* DEVICE_ID  = "EWS-GEN-349";

#define VIB_PIN D6
#define LED_PIN D4

void setup() {
  Serial.begin(115200);
  pinMode(VIB_PIN, INPUT);
  pinMode(LED_PIN, OUTPUT);

  WiFi.begin(WIFI_SSID, WIFI_PASS);
  Serial.print("Connecting to WiFi");
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
    digitalWrite(LED_PIN, LOW); delay(100); digitalWrite(LED_PIN, HIGH);
  }
  Serial.println("\nConnected!");
  Serial.print("IP: ");
  Serial.println(WiFi.localIP());
}

void loop() {
  unsigned long vibrationStart = millis();
  int vibrationCount = 0;

  while (millis() - vibrationStart < 1000) {
    if (digitalRead(VIB_PIN) == LOW) {
      vibrationCount++;
    }
    delay(1);
  }

  float magnitude = 0.0;
  if (vibrationCount > 100) magnitude = 3.0;
  if (vibrationCount > 500) magnitude = 5.0;
  if (vibrationCount > 1000) magnitude = 7.0;

  Serial.print("Vibration Count: ");
  Serial.print(vibrationCount);
  Serial.print(" | Magnitude: ");
  Serial.println(magnitude);

  if (WiFi.status() == WL_CONNECTED) {
    BearSSL::WiFiClientSecure client;
    client.setInsecure();

    HTTPClient http;
    http.begin(client, SERVER_URL);
    http.addHeader("Content-Type", "application/json");

    String payload = "{";
    payload += "\"id\":\"" + String(DEVICE_ID) + "\",";
    payload += "\"type\":\"earthquake\",";
    payload += "\"value\":" + String(vibrationCount) + ",";      // penting: VALUE = COUNT
    payload += "\"magnitude\":" + String(magnitude, 2) + ",";    // tambahan info
    payload += "\"count\":" + String(vibrationCount) + ",";
    payload += "\"battery\":100,";
    payload += "\"wifi\":" + String(WiFi.RSSI());
    payload += "}";

    int httpResponseCode = http.POST(payload);

    Serial.print("HTTP Response Code: ");
    Serial.println(httpResponseCode);

    if (httpResponseCode > 0) {
      String response = http.getString();
      Serial.print("Server Response: ");
      Serial.println(response);
    } else {
      Serial.println("POST failed (try checking URL/HTTPS).");
    }

    http.end();
  } else {
    Serial.println("WiFi Disconnected, reconnecting...");
    WiFi.reconnect();
  }

  delay(5000);
}