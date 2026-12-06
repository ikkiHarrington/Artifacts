// TinyUSB の設定。TinyUSB がビルド時に読み込む(ファイル名は決まっている)。
// TinyUSB の公式サンプル(lib/tinyusb/examples/device/hid_composite)の設定を、キーボード 1 つ用に絞ったもの。

#ifndef TUSB_CONFIG_H_
#define TUSB_CONFIG_H_

// CFG_TUSB_MCU(RP2040)と CFG_TUSB_OS は、SDK がビルドの設定で渡してくれる。

#define CFG_TUD_ENABLED 1                 // デバイス(PC につながれる側)として使う
#define CFG_TUD_MAX_SPEED OPT_MODE_FULL_SPEED  // RP2040 の USB は Full Speed(12 Mbps)まで
#define CFG_TUD_ENDPOINT0_SIZE 64

// 使う機能(クラス)の数。キーボード(HID)だけを 1 つ使う。
#define CFG_TUD_HID 1
#define CFG_TUD_CDC 0
#define CFG_TUD_MSC 0
#define CFG_TUD_MIDI 0
#define CFG_TUD_VENDOR 0

// HID で 1 回に送る最大のバイト数。キーボードのレポートは 8 バイト。
#define CFG_TUD_HID_EP_BUFSIZE 8

#endif
