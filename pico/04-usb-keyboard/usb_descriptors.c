// USB ディスクリプタ:PC に「この機器は何で、どう話せばよいか」を伝える自己紹介の表。
//
// PC は USB につながった機器に、まずディスクリプタを順に問い合わせる(これを「列挙」という)。
// TinyUSB は、問い合わせが来るたびに下の tud_descriptor_*_cb() を呼び、返した表をそのまま PC に送る。
//
// 「TODO(課題 1)」の箇所を自分で埋める。README.md の課題 1 を参照。

#include <string.h>

#include "tusb.h"

// ---------------------------------------------------------------------------
// デバイスディスクリプタ:機器全体の自己紹介(1 つだけ)
// ---------------------------------------------------------------------------

// VID(ベンダー ID)と PID(製品 ID)。PC はこの組で機器を見分け、ドライバーを選ぶ。
// 0xCAFE は TinyUSB が試作用に使っている値。製品として配るときは、正式に取得した値を使う。
#define USB_VID 0xCAFE
#define USB_PID 0x4004

static tusb_desc_device_t const desc_device = {
    .bLength            = sizeof(tusb_desc_device_t),
    .bDescriptorType    = TUSB_DESC_DEVICE,
    .bcdUSB             = 0x0200,  // USB 2.0
    .bDeviceClass       = 0x00,    // 0:機器の種類はインターフェースごとに書く(下の HID)
    .bDeviceSubClass    = 0x00,
    .bDeviceProtocol    = 0x00,
    .bMaxPacketSize0    = CFG_TUD_ENDPOINT0_SIZE,
    .idVendor           = USB_VID,
    .idProduct          = USB_PID,
    .bcdDevice          = 0x0100,  // 機器のバージョン 1.00
    .iManufacturer      = 1,       // メーカー名は文字列の 1 番(下の string_desc_arr)
    .iProduct           = 2,       // 製品名は 2 番
    .iSerialNumber      = 3,       // シリアル番号は 3 番
    .bNumConfigurations = 1,
};

uint8_t const *tud_descriptor_device_cb(void) {
    return (uint8_t const *)&desc_device;
}

// ---------------------------------------------------------------------------
// HID レポートディスクリプタ:キーボードが送るデータ(レポート)の形を説明する表
// ---------------------------------------------------------------------------

// TODO(課題 1):キーボード用のレポートディスクリプタにする。
//   TinyUSB には、標準的なキーボードの表を作るマクロがある(hid_device.h)。
//   今の中身は、ビルドを通すためだけの仮のもの。
static uint8_t const desc_hid_report[] = {
    0x00,
};

uint8_t const *tud_hid_descriptor_report_cb(uint8_t instance) {
    (void)instance;
    return desc_hid_report;
}

// ---------------------------------------------------------------------------
// コンフィギュレーションディスクリプタ:機器の中にある「機能(インターフェース)」の一覧
// ---------------------------------------------------------------------------

// インターフェースの番号。この機器はキーボード(HID)1 つだけ。
enum {
    ITF_NUM_HID,
    ITF_NUM_TOTAL,
};

// キーボードがキーの状態を PC へ送るときに使うエンドポイント(通り道)の番号。
// 0x80 の bit は「機器 → PC」の向き(IN)を表す。0x81 は「IN の 1 番」。
#define EPNUM_HID 0x81

// TODO(課題 1):HID のインターフェースを足したら、その長さも足す。
#define CONFIG_TOTAL_LEN (TUD_CONFIG_DESC_LEN)

static uint8_t const desc_configuration[] = {
    // コンフィギュレーション番号、インターフェースの数、文字列の番号、全体の長さ、属性、最大電流(mA)
    // TODO(課題 1):インターフェースの数を、実際の数にする(今は 0)。
    TUD_CONFIG_DESCRIPTOR(1, 0, 0, CONFIG_TOTAL_LEN, 0, 100),

    // TODO(課題 1):ここに HID(キーボード)のインターフェースを 1 行足す。
    //   TinyUSB のマクロを使う(usbd.h)。引数は、インターフェースの番号、文字列の番号、
    //   プロトコル、レポートディスクリプタの長さ、エンドポイントの番号、1 回に送る最大の長さ、
    //   PC が問い合わせる間隔(ms)。
};

uint8_t const *tud_descriptor_configuration_cb(uint8_t index) {
    (void)index;
    return desc_configuration;
}

// ---------------------------------------------------------------------------
// 文字列ディスクリプタ:メーカー名・製品名など(Windows の「デバイスとプリンター」などに出る)
// ---------------------------------------------------------------------------

static char const *string_desc_arr[] = {
    (const char[]){0x09, 0x04},  // 0:対応する言語(0x0409 = 英語(米国))
    "pico-study",                // 1:メーカー名
    "Pico Macro Keyboard",       // 2:製品名  TODO(課題 1):自分で決めた名前に変える
    "000001",                    // 3:シリアル番号
};

// USB の文字列は UTF-16 で送る決まり。英数字だけを想定して、1 文字ずつ 16 ビットに広げる。
static uint16_t desc_str[32 + 1];

uint16_t const *tud_descriptor_string_cb(uint8_t index, uint16_t langid) {
    (void)langid;
    size_t count;

    if (index == 0) {
        memcpy(&desc_str[1], string_desc_arr[0], 2);
        count = 1;
    } else {
        if (index >= sizeof(string_desc_arr) / sizeof(string_desc_arr[0])) {
            return NULL;
        }
        const char *str = string_desc_arr[index];
        count = strlen(str);
        if (count > 32) {
            count = 32;
        }
        for (size_t i = 0; i < count; i++) {
            desc_str[1 + i] = (uint16_t)str[i];
        }
    }

    // 先頭の 16 ビット:上位 8 ビットが種類(文字列)、下位 8 ビットが全体のバイト数
    desc_str[0] = (uint16_t)((TUSB_DESC_STRING << 8) | (2 * count + 2));
    return desc_str;
}
