// 06-logic-analyzer: Pico を 6 チャンネルのロジックアナライザにする。
//
// GP2〜GP7(CH0〜CH5)の High / Low を、できるだけ速く何万回も読んでメモリにためる。
// ためた結果を VCD という形式の文字にしてシリアルに出す。それをファイルに保存して、PC の PulseView で波形として見る。
// 見る信号は、もう 1 枚の Pico で動かす 05-comm の送り手が出す。配線は README.md を参照。
//
// SW1(GP14)を押すか、シリアルモニターから Enter を送ると、1 回取り込む。
//
// 「TODO(課題 N)」の箇所を自分で実装する。課題の順番・確かめ方・ヒントは README.md を参照。
// TODO のままでもビルドは通る(取り込んでも、何も変化がないと表示される)。

#include <stdio.h>

#include "pico/stdlib.h"
#include "hardware/sync.h"

#define LED_PIN PICO_DEFAULT_LED_PIN
#define SW1_PIN 14

// 取り込むピン:GP2〜GP7 の 6 本(4〜7・9・10 番ピン。8 番ピンは GND)
#define FIRST_PIN    2
#define NUM_CHANNELS 6
#define CHANNEL_MASK ((1u << NUM_CHANNELS) - 1)  // 下位 6 ビット = 0b111111

// 1 回に取り込む回数。1 回分を 1 バイト(下位 6 ビットだけ使う)でためる。
#define NUM_SAMPLES 65536

// トリガー(変化)を待つ最長の時間。05 の送り手は 500 ms ごとに送るので、それより長くする。
#define TRIGGER_TIMEOUT_US 2000000

static uint8_t samples[NUM_SAMPLES];

// ---------------------------------------------------------------------------
// 課題 1:ピンを読んでためる
// ---------------------------------------------------------------------------

// TODO(課題 1):GP2〜GP7 を入力にする。見る相手の信号を邪魔しないよう、プルアップもプルダウンも外す。
static void analyzer_pins_init(void) {
}

// TODO(課題 1):今の GP2〜GP7 の状態を、CH0 が bit 0、…、CH5 が bit 5 になるように返す。
//   GPIO をまとめて読む SDK の関数を使い、FIRST_PIN の分だけ右にずらす。
static inline uint8_t read_channels(void) {
    return 0;
}

// ---------------------------------------------------------------------------
// 課題 2:変化を待ってから取り込む(トリガー)
// ---------------------------------------------------------------------------

// TODO(課題 2):今の状態から何かが変化するまで待つ。変化したら true、
//   TRIGGER_TIMEOUT_US たっても変化しなければ false を返す。
static bool wait_for_trigger(uint8_t idle) {
    (void)idle;
    return true;
}

// ---------------------------------------------------------------------------
// 課題 1・2:取り込む
// ---------------------------------------------------------------------------

// 取り込み、かかった時間(µs)を返す。トリガーが来なければ 0 を返す。
//
// TODO(課題 1):samples[0]〜samples[NUM_SAMPLES - 1] に read_channels() の値をためる。
//   ためる前と後の時刻を time_us_32() で取り、その差を返す。
//   ためている間は割り込みを止めて、読む間隔が途中で空かないようにする(理由は README)。
// TODO(課題 2):ためる前に wait_for_trigger() で変化を待つ。待つ間も割り込みは止めておく。
static uint32_t capture(void) {
    return 1;
}

// ---------------------------------------------------------------------------
// 課題 3:VCD にして出力する
// ---------------------------------------------------------------------------

// TODO(課題 3):取り込んだ結果を VCD 形式で printf する。
//   1 サンプルの時間は elapsed_us / NUM_SAMPLES。値が前のサンプルから変わったところだけ書く。
//   VCD の書き方は README を参照。
static void print_vcd(uint32_t elapsed_us) {
    (void)elapsed_us;
}

// ---------------------------------------------------------------------------

// 取り込んだ結果のまとめ(サンプルの速さと、チャンネルごとの変化の回数)を表示する。
static void print_summary(uint32_t elapsed_us) {
    printf("captured %d samples in %lu us (%.2f MS/s, %.1f ns/sample)\n",
           NUM_SAMPLES, (unsigned long)elapsed_us,
           (double)NUM_SAMPLES / elapsed_us, elapsed_us * 1000.0 / NUM_SAMPLES);
    for (int ch = 0; ch < NUM_CHANNELS; ch++) {
        int edges = 0;
        for (int i = 1; i < NUM_SAMPLES; i++) {
            if (((samples[i] ^ samples[i - 1]) >> ch) & 1) {
                edges++;
            }
        }
        printf("  CH%d (GP%d): first=%d edges=%d\n", ch, FIRST_PIN + ch, (samples[0] >> ch) & 1, edges);
    }
}

// SW1 が押されるか、シリアルから何か届くまで待つ。
static void wait_for_start_request(void) {
    printf("\npress SW1 or send Enter to capture\n");
    while (true) {
        if (!gpio_get(SW1_PIN)) {
            sleep_ms(300);  // 押したときのチャタリングと、指を離すまでを待つ
            return;
        }
        if (getchar_timeout_us(0) != PICO_ERROR_TIMEOUT) {
            return;
        }
        sleep_ms(10);
    }
}

int main(void) {
    stdio_init_all();

    gpio_init(LED_PIN);
    gpio_set_dir(LED_PIN, GPIO_OUT);
    gpio_init(SW1_PIN);
    gpio_set_dir(SW1_PIN, GPIO_IN);
    gpio_pull_up(SW1_PIN);

    analyzer_pins_init();

    printf("06-logic-analyzer: CH0-CH%d = GP%d-GP%d\n", NUM_CHANNELS - 1, FIRST_PIN, FIRST_PIN + NUM_CHANNELS - 1);

    while (true) {
        wait_for_start_request();
        printf("waiting for trigger...\n");

        gpio_put(LED_PIN, true);
        uint32_t elapsed_us = capture();
        gpio_put(LED_PIN, false);

        if (elapsed_us == 0) {
            printf("no change within %d ms\n", TRIGGER_TIMEOUT_US / 1000);
            continue;
        }
        print_summary(elapsed_us);
        print_vcd(elapsed_us);
    }
}
