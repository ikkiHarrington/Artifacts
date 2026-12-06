// 03-temperature: RP2040 の内蔵温度センサーを ADC で読み、一定の間隔で温度を表示する。
//
// 配線は 01 と同じ(Debug Probe だけ)。追加の部品はいらない。
// 一定の間隔で読む方法を 2 通り用意し、USE_REPEATING_TIMER で切り替える。
//
// 「TODO(課題 N)」の箇所を自分で実装する。課題の順番・確かめ方・ヒントは README.md を参照。
// TODO のままでもビルドは通る(raw=0 と表示されるだけ)。

#include <stdio.h>

#include "pico/stdlib.h"
#include "hardware/adc.h"

// 0:sleep_ms で待つ(課題 1・2)。1:タイマーで呼んでもらう(課題 3 で切り替える)。
#define USE_REPEATING_TIMER 0

// 温度を読む間隔。
#define SAMPLE_INTERVAL_MS 1000

// 1 回の表示のついでにする「重い処理」の代わりの待ち時間。課題 3 で 200 にして試す。
#define EXTRA_WORK_MS 0

// 1 回の表示で ADC を何回読んで平均するか。課題 4 で使う。
#define AVERAGE_COUNT 1

#define LED_PIN PICO_DEFAULT_LED_PIN

// ---------------------------------------------------------------------------
// 課題 1・2:ADC で読んで、温度に換算する
// ---------------------------------------------------------------------------

// TODO(課題 1):ADC を使えるようにし、温度センサーを有効にして、温度センサーの入力を選ぶ。
static void temp_sensor_init(void) {
}

// TODO(課題 1):ADC で 1 回変換して、その値(0〜4095)を返す。
static uint16_t read_raw(void) {
    return 0;
}

// TODO(課題 2):ADC の値を温度(℃)に換算して返す。
//   「ADC の値 → 電圧 → 温度」の 2 段階で考える。換算式はデータシートの温度センサーの節にある。
//   引数が float なのは、課題 4 で平均した値(小数を含む)も渡せるようにするため。
static float raw_to_celsius(float raw) {
    (void)raw;
    return 0.0f;
}

// TODO(課題 4):read_raw() を AVERAGE_COUNT 回読んで、その平均を返す。
static float read_raw_average(void) {
    return read_raw();
}

static void print_sample(void) {
    float raw = read_raw_average();
    printf("t=%lu ms raw=%.1f temp=%.2f C\n",
           (unsigned long)to_ms_since_boot(get_absolute_time()), raw, raw_to_celsius(raw));
    gpio_put(LED_PIN, !gpio_get(LED_PIN));  // 読むたびに LED を反転する(動いている目印)

    busy_wait_ms(EXTRA_WORK_MS);  // 「ほかの重い処理」の代わり
}

// ---------------------------------------------------------------------------
// 課題 1・2:sleep_ms で間隔をあける
// ---------------------------------------------------------------------------

static void run_sleep(void) {
    while (true) {
        print_sample();
        sleep_ms(SAMPLE_INTERVAL_MS);
    }
}

// ---------------------------------------------------------------------------
// 課題 3:タイマーで定期的に呼んでもらう
// ---------------------------------------------------------------------------

// 「読む時刻になった」という印。タイマーの関数で true にし、run_timer() で読む。
static volatile bool sample_due = false;

// TODO(課題 3):タイマーから呼ばれる関数。sample_due を true にする。
//   戻り値で「次も呼ぶかどうか」を決める。関数の形は、タイマーを登録する SDK の関数が決めている。
static bool timer_callback(repeating_timer_t *rt) {
    (void)rt;
    return false;
}

static void run_timer(void) {
    // タイマーの情報を SDK が書き込む場所。タイマーを使っている間ずっと残しておく必要がある。
    static repeating_timer_t timer;

    // TODO(課題 3):SAMPLE_INTERVAL_MS ごとに timer_callback が呼ばれるよう登録する。
    (void)timer;

    while (true) {
        if (sample_due) {
            sample_due = false;
            print_sample();
        }
        tight_loop_contents();
    }
}

int main(void) {
    stdio_init_all();

    gpio_init(LED_PIN);
    gpio_set_dir(LED_PIN, GPIO_OUT);

    temp_sensor_init();

    printf("03-temperature: timer=%s average=%d\n", USE_REPEATING_TIMER ? "repeating" : "sleep", AVERAGE_COUNT);

#if USE_REPEATING_TIMER
    run_timer();
#else
    run_sleep();
#endif
}
