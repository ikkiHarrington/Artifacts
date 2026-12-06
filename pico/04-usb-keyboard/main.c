// 04-usb-keyboard: Pico を USB キーボードにして、2 つのボタンにショートカットを割り当てる。
//
// SW1(GP14)と SW2(GP15)は 02 と同じ配線。Pico の USB を PC につなぐと、キーボードとして認識される。
// USB はキーボードに使うので、printf の出力は UART(Debug Probe の U ポート)だけに出る。
//
// 「TODO(課題 N)」の箇所を自分で実装する。課題の順番・確かめ方・ヒントは README.md を参照。
// usb_descriptors.c にも TODO がある(課題 1)。
// TODO のままでもビルドは通る(キーボードとしては動かない)。

#include <stdio.h>

#include "pico/stdlib.h"
#include "tusb.h"

#define LED_PIN PICO_DEFAULT_LED_PIN
#define SW1_PIN 14
#define SW2_PIN 15

// ボタンを読む間隔。02 の課題 1 と同じく、間隔をあけて読むことでチャタリングを避ける。
#define POLL_INTERVAL_MS 10

static void buttons_init(void) {
    const uint pins[] = {SW1_PIN, SW2_PIN};
    for (int i = 0; i < 2; i++) {
        gpio_init(pins[i]);
        gpio_set_dir(pins[i], GPIO_IN);
        gpio_pull_up(pins[i]);
    }
}

// ---------------------------------------------------------------------------
// 課題 2・3:ボタンの状態をキーボードのレポートにして送る
// ---------------------------------------------------------------------------

// ボタンの状態が変わったときに呼ばれる。今のボタンの状態に合わせたレポートを PC に送る。
// 送れたら true を返す(送れなかったら、次の周回でもう一度呼ばれる)。
//
// TODO(課題 2):SW1 を押している間は「a」のキーが押されている、というレポートを送る。
//   どちらも押していないときは「何も押されていない」レポートを送る(送らないとどうなるかは README)。
// TODO(課題 3):SW1 を Ctrl+C、SW2 を Ctrl+V にする。両方を同時に押したときも考える。
static bool send_keyboard_report(bool sw1, bool sw2) {
    (void)sw1;
    (void)sw2;
    return true;
}

static void hid_task(void) {
    static bool last_sw1 = false;
    static bool last_sw2 = false;
    static bool pending = false;  // 前回、送れずに残っているか

    bool sw1 = !gpio_get(SW1_PIN);
    bool sw2 = !gpio_get(SW2_PIN);

    if (sw1 != last_sw1 || sw2 != last_sw2 || pending) {
        printf("SW1=%d SW2=%d\n", sw1, sw2);
        last_sw1 = sw1;
        last_sw2 = sw2;
        pending = !send_keyboard_report(sw1, sw2);
    }
}

// ---------------------------------------------------------------------------
// TinyUSB から呼ばれる関数(コールバック)
// ---------------------------------------------------------------------------

// PC が「今のレポートを読ませて」と問い合わせてきたときに呼ばれる。ここでは使わない(0 を返すと断る)。
uint16_t tud_hid_get_report_cb(uint8_t instance, uint8_t report_id, hid_report_type_t report_type,
                               uint8_t *buffer, uint16_t reqlen) {
    (void)instance;
    (void)report_id;
    (void)report_type;
    (void)buffer;
    (void)reqlen;
    return 0;
}

// PC からキーボードへデータが送られてきたときに呼ばれる。
// TODO(課題 4):Caps Lock の状態を受け取り、Caps Lock がオンの間は Pico の LED を点ける。
void tud_hid_set_report_cb(uint8_t instance, uint8_t report_id, hid_report_type_t report_type,
                           uint8_t const *buffer, uint16_t bufsize) {
    (void)instance;
    (void)report_id;
    (void)report_type;
    (void)buffer;
    (void)bufsize;
}

// PC に認識された(列挙が終わった)ときと、外されたときに呼ばれる。
void tud_mount_cb(void) {
    printf("USB mounted\n");
}

void tud_umount_cb(void) {
    printf("USB unmounted\n");
}

int main(void) {
    stdio_init_all();

    gpio_init(LED_PIN);
    gpio_set_dir(LED_PIN, GPIO_OUT);
    buttons_init();

    // TinyUSB をデバイスとして起動する。0 は USB の口の番号(RP2040 には 1 つだけ)。
    tusb_rhport_init_t dev_init = {
        .role = TUSB_ROLE_DEVICE,
        .speed = TUSB_SPEED_AUTO,
    };
    tusb_init(0, &dev_init);

    printf("04-usb-keyboard: start\n");

    uint32_t next_poll_ms = 0;
    while (true) {
        // USB の処理を進める。PC からの問い合わせへの返事などは、すべてこの中で行われる。
        // 長く呼ばないと PC への返事が遅れるので、このループでは sleep_ms で待たない。
        tud_task();

        uint32_t now_ms = to_ms_since_boot(get_absolute_time());
        if ((int32_t)(now_ms - next_poll_ms) >= 0) {
            next_poll_ms = now_ms + POLL_INTERVAL_MS;
            hid_task();
        }
    }
}
