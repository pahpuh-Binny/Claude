// Monochrome OLED (SSD1306 128x64, I2C) display backend for generic ESP32 +
// OLED boards. Active only when the firmware is built with -DUSE_OLED=1; the
// colour TFT backend in display.cpp is compiled otherwise.
//
// Boards wire the OLED to all sorts of pins, so begin() probes the common pin
// pairs listed in config.h and uses the first display that answers. If none
// answer, every call here is a no-op ("headless") and the firmware is still
// fully usable over the serial console and the LED.
#ifdef USE_OLED

#include "display.h"
#include "config.h"
#include <Arduino.h>
#include <Wire.h>
#include <U8g2lib.h>

namespace {
  U8G2* g_oled = nullptr;              // null => headless
  bool  g_have = false;

  Mode  g_mode = MODE_BEACON;

  // Cached state so render() can redraw the whole 128x64 frame at a sane rate.
  Stats    g_s{};
  uint8_t  g_ch = 0;
  uint16_t g_rate = 0;
  char     g_extra[40] = "";
  char     g_note[28]  = "";
  bool     g_blink = false;

  // Radar motion history: a scrolling graph along the bottom of the screen.
  static const int HIST = 128;
  uint8_t g_hist[HIST];                // 0..31 px bar heights
  int     g_histHead = 0;              // next write index (ring buffer)
  uint32_t g_lastHistMs = 0;

  struct PinSet { int sda, scl, rst; };

  bool probePins(int sda, int scl) {
    Wire.begin(sda, scl);
    Wire.setClock(400000);
    Wire.beginTransmission(CFG_OLED_ADDR);
    return Wire.endTransmission() == 0;
  }

  void drawHeader(const char* title) {
    g_oled->setFont(u8g2_font_6x10_tf);
    g_oled->drawStr(0, 8, title);
    g_oled->drawHLine(0, 11, 128);
  }

  // Full-frame redraw, rate-limited so we don't hammer the I2C bus.
  void render(bool force) {
    if (!g_have) return;
    static uint32_t last = 0;
    uint32_t now = millis();
    if (!force && (now - last) < 66) return;   // ~15 fps cap
    last = now;

    g_oled->clearBuffer();
    char buf[28];

    switch (g_mode) {
      case MODE_BEACON: {
        drawHeader("CSI BEACON  TX");
        g_oled->setFont(u8g2_font_6x10_tf);
        snprintf(buf, sizeof(buf), "%s", g_extra);        // SSID ...
        g_oled->drawStr(0, 24, buf);
        snprintf(buf, sizeof(buf), "ch %u   %u Hz", g_ch, g_rate);
        g_oled->drawStr(0, 36, buf);
        snprintf(buf, sizeof(buf), "TX %lu", (unsigned long)g_s.txFrames);
        g_oled->drawStr(0, 48, buf);
        if (g_blink) g_oled->drawDisc(122, 44, 4);        // heartbeat dot
        break;
      }
      case MODE_RADAR: {
        drawHeader("CSI RADAR  RX");
        g_oled->setFont(u8g2_font_5x7_tf);
        snprintf(buf, sizeof(buf), "ch%u csi%lu %ddBm",
                 g_ch, (unsigned long)g_s.rxCsi, g_s.lastRssi);
        g_oled->drawStr(0, 20, buf);

        // Motion bar (0..1 -> 0..128 px).
        int bw = (int)(g_s.motion * 128.0f);
        if (bw < 0) bw = 0; if (bw > 128) bw = 128;
        g_oled->drawFrame(0, 23, 128, 6);
        g_oled->drawBox(0, 23, bw, 6);
        if (g_s.motion > 0.5f) g_oled->drawStr(96, 20, "MOVE");

        // Scrolling motion history graph (bottom 32 px), oldest at left.
        const int base = 63;          // bottom row
        for (int x = 0; x < HIST; ++x) {
          int idx = (g_histHead + x) % HIST;
          int h = g_hist[idx];
          if (h > 0) g_oled->drawVLine(x, base - h, h);
        }
        break;
      }
      case MODE_LORA: {
        drawHeader("LoRa LINK");
        g_oled->setFont(u8g2_font_6x10_tf);
        g_oled->drawStr(0, 24, g_extra);                  // freq/SF or "no module"
        snprintf(buf, sizeof(buf), "RX %lu  TX %lu",
                 (unsigned long)g_s.loraRx, (unsigned long)g_s.loraTx);
        g_oled->drawStr(0, 36, buf);
        snprintf(buf, sizeof(buf), "rssi %d", g_s.lastRssi);
        g_oled->drawStr(0, 48, buf);
        break;
      }
      default: break;
    }

    // One-line note along the very bottom (not in radar, which uses that space).
    if (g_mode != MODE_RADAR && g_note[0]) {
      g_oled->setFont(u8g2_font_5x7_tf);
      g_oled->drawStr(0, 63, g_note);
    }

    g_oled->sendBuffer();
  }
}

namespace display {

void begin() {
  for (int i = 0; i < HIST; ++i) g_hist[i] = 0;

  const PinSet probe[] = CFG_OLED_PROBE;
  const int n = sizeof(probe) / sizeof(probe[0]);
  for (int i = 0; i < n; ++i) {
    if (probePins(probe[i].sda, probe[i].scl)) {
      int rst = probe[i].rst < 0 ? U8X8_PIN_NONE : probe[i].rst;
      g_oled = new U8G2_SSD1306_128X64_NONAME_F_HW_I2C(
                   U8G2_R0, rst, probe[i].scl, probe[i].sda);
      g_oled->setI2CAddress(CFG_OLED_ADDR << 1);   // U8g2 wants the 8-bit form
      g_oled->begin();
      g_oled->setFontMode(1);
      g_oled->setDrawColor(1);
      g_have = true;
      Serial.printf("[oled] found on SDA=%d SCL=%d RST=%d\n",
                    probe[i].sda, probe[i].scl, probe[i].rst);
      // Splash so a working screen is obvious immediately.
      g_oled->clearBuffer();
      g_oled->setFont(u8g2_font_6x10_tf);
      g_oled->drawStr(0, 20, "CSI Beacon");
      g_oled->drawStr(0, 34, "fw " FW_VERSION);
      g_oled->sendBuffer();
      return;
    }
  }
  Serial.println(F("[oled] none found; running headless (serial + LED)"));
}

void setMode(Mode m) {
  g_mode = m;
  g_note[0] = 0;
  render(true);
}

void status(Mode m, const Stats& s, uint8_t channel, uint16_t rate, const char* extra) {
  g_mode = m;
  g_s = s;
  g_ch = channel;
  g_rate = rate;
  g_blink = !g_blink;
  if (extra) { strncpy(g_extra, extra, sizeof(g_extra) - 1); g_extra[sizeof(g_extra) - 1] = 0; }
  render(true);
}

void radarColumn(const uint8_t* amp, int n, const Stats& s) {
  // On a mono screen we don't draw the per-subcarrier waterfall; instead we
  // keep the "radar" feel with a scrolling motion-history graph. Sample the
  // motion metric at ~20 Hz regardless of how fast CSI frames arrive.
  g_s = s;
  (void)amp; (void)n;
  uint32_t now = millis();
  if (now - g_lastHistMs >= 48) {
    g_lastHistMs = now;
    int h = (int)(s.motion * 31.0f);
    if (h < 0) h = 0; if (h > 31) h = 31;
    g_hist[g_histHead] = (uint8_t)h;
    g_histHead = (g_histHead + 1) % HIST;
    render(false);   // rate-limited inside
  }
}

void note(const char* line) {
  if (line) { strncpy(g_note, line, sizeof(g_note) - 1); g_note[sizeof(g_note) - 1] = 0; }
  else g_note[0] = 0;
}

} // namespace display

#endif // USE_OLED
