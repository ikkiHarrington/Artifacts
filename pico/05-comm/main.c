// 05-comm: Pico 2 枚を線でつなぎ、UART・I2C・SPI の 3 通りで数を送る。
//
// 2 枚に同じプログラムを書き込む。GP22 を GND につないだほうが「受け手」、つないでいないほうが「送り手」になる。
// 送り手は 500 ms ごとに数(count)を 1 つ増やして送り、受け手は受け取った数を表示する。
// どの方法で送るかは PROTOCOL で切り替える(2 枚とも同じ値にして書き込む)。配線は README.md を参照。
//
// 「TODO(課題 N)」の箇所を自分で実装する。課題の順番・確かめ方・ヒントは README.md を参照。
// TODO のままでもビルドは通る(何も送られず、何も届かない)。

#include <stdio.h>
#include <string.h>

#include "pico/stdlib.h"
#include "pico/i2c_slave.h"
#include "hardware/i2c.h"
#include "hardware/spi.h"
#include "hardware/uart.h"

#define PROTOCOL_UART 1  // 課題 1
#define PROTOCOL_I2C  2  // 課題 2
#define PROTOCOL_SPI  3  // 課題 3
#define PROTOCOL PROTOCOL_UART

#define LED_PIN PICO_DEFAULT_LED_PIN

// GND につなぐと受け手になるピン(29 番ピン。隣の 28 番が GND)
#define ROLE_PIN 22

// 送り手が送る間隔
#define SEND_INTERVAL_MS 500

// UART:UART1 を使う(UART0 は Debug Probe へのログに使っているため)
#define UART_ID     uart1
#define UART_BAUD   115200
#define UART_TX_PIN 4  // 6 番ピン
#define UART_RX_PIN 5  // 7 番ピン

// I2C:I2C0 を使う
#define I2C_ID      i2c0
#define I2C_BAUD    100000  // 100 kHz(標準モード)
#define I2C_SDA_PIN 8       // 11 番ピン
#define I2C_SCL_PIN 9       // 12 番ピン
#define I2C_ADDR    0x17    // 受け手の住所(アドレス)。0x08〜0x77 から自由に選んでよい

// SPI:SPI0 を使う
#define SPI_ID      spi0
#define SPI_BAUD    1000000  // 1 MHz
#define SPI_RX_PIN  16       // 21 番ピン
#define SPI_CSN_PIN 17       // 22 番ピン
#define SPI_SCK_PIN 18       // 24 番ピン
#define SPI_TX_PIN  19       // 25 番ピン

// ---------------------------------------------------------------------------
// 課題 1:UART
// ---------------------------------------------------------------------------

// TODO(課題 1):UART を UART_BAUD の速さで使えるようにし、UART_TX_PIN と UART_RX_PIN を UART につなぐ。
//   送り手・受け手の両方で同じ設定にする。
static void uart_setup(void) {
}

// TODO(課題 1):text の文字列を、UART で送る。
static void uart_send_text(const char *text) {
    (void)text;
}

// TODO(課題 1):届いている文字があれば 1 文字読んで返す。なければ -1 を返す(待たない)。
static int uart_read_char(void) {
    return -1;
}

static void uart_sender_send(uint32_t count) {
    char text[32];
    snprintf(text, sizeof(text), "count=%lu\n", (unsigned long)count);
    uart_send_text(text);
    printf("send: %s", text);
}

static void uart_receiver_loop(void) {
    char line[64];
    size_t len = 0;
    while (true) {
        int c = uart_read_char();
        if (c < 0) {
            continue;
        }
        if (c == '\n' || len == sizeof(line) - 1) {  // 1 行そろったら表示する
            line[len] = '\0';
            printf("recv: %s\n", line);
            gpio_put(LED_PIN, !gpio_get(LED_PIN));
            len = 0;
        } else {
            line[len++] = (char)c;
        }
    }
}

// ---------------------------------------------------------------------------
// 課題 2:I2C
// ---------------------------------------------------------------------------

// 受け手:割り込みの中で 1 バイトずつ受け取って、ここにためる
static uint8_t i2c_rx_buf[4];
static size_t i2c_rx_len = 0;
static volatile uint32_t i2c_received_count = 0;  // 4 バイトそろった値
static volatile bool i2c_received = false;         // そろったら true

// TODO(課題 2):I2C を I2C_BAUD の速さで使えるようにし、I2C_SDA_PIN と I2C_SCL_PIN を I2C につなぐ。
//   2 本とも内部プルアップを有効にする(理由は README)。送り手・受け手の両方で使う。
static void i2c_setup_pins(void) {
}

// TODO(課題 2):受け手が、送り手から呼ばれたときに SDK から呼ばれる関数。
//   データが届いた(I2C_SLAVE_RECEIVE)ら、届いている分を i2c_rx_buf に読み込む。
//   送り手が送り終えた(I2C_SLAVE_FINISH)ら、4 バイトそろっていれば i2c_received_count に組み立てて
//   i2c_received を true にし、i2c_rx_len を 0 に戻す。
static void i2c_slave_handler(i2c_inst_t *i2c, i2c_slave_event_t event) {
    (void)i2c;
    (void)event;
}

static void i2c_receiver_setup(void) {
    i2c_setup_pins();
    // TODO(課題 2):I2C_ID を、住所 I2C_ADDR の受け手(スレーブ)にし、i2c_slave_handler を登録する。
}

// TODO(課題 2):count を 4 バイト(下の桁から順)にして、住所 I2C_ADDR の受け手へ送る。
//   送れたかどうか(SDK の関数の戻り値)を printf で表示する。
static void i2c_sender_send(uint32_t count) {
    (void)count;
}

static void i2c_receiver_loop(void) {
    while (true) {
        if (i2c_received) {
            i2c_received = false;
            printf("recv: count=%lu\n", (unsigned long)i2c_received_count);
            gpio_put(LED_PIN, !gpio_get(LED_PIN));
        }
        tight_loop_contents();
    }
}

// ---------------------------------------------------------------------------
// 課題 3:SPI
// ---------------------------------------------------------------------------

// TODO(課題 3):SPI を SPI_BAUD の速さ・8 ビット単位で使えるようにし、4 本のピンを SPI につなぐ。
//   受け手は、スレーブにする。送り手と受け手で、クロックの形(CPOL・CPHA)をそろえる。
static void spi_setup(bool receiver) {
    (void)receiver;
}

// TODO(課題 3):1 バイト(count の下位 8 ビット)を送り、同時に受け手から返ってきた 1 バイトを受け取る。
//   送った値と返ってきた値を printf で表示する。
static void spi_sender_send(uint32_t count) {
    (void)count;
}

// TODO(課題 3):受け手。返す値を用意したうえで、送り手から 1 バイト届くまで待って受け取る。
//   返す値は「前回受け取った値」にする。受け取った値を printf で表示する。
static void spi_receiver_loop(void) {
    while (true) {
        tight_loop_contents();
    }
}

// ---------------------------------------------------------------------------

static void sender_send(uint32_t count) {
#if PROTOCOL == PROTOCOL_UART
    uart_sender_send(count);
#elif PROTOCOL == PROTOCOL_I2C
    i2c_sender_send(count);
#else
    spi_sender_send(count);
#endif
}

static void run_sender(void) {
#if PROTOCOL == PROTOCOL_UART
    uart_setup();
#elif PROTOCOL == PROTOCOL_I2C
    i2c_setup_pins();
#else
    spi_setup(false);
#endif

    uint32_t count = 0;
    while (true) {
        count++;
        sender_send(count);
        gpio_put(LED_PIN, !gpio_get(LED_PIN));
        sleep_ms(SEND_INTERVAL_MS);
    }
}

static void run_receiver(void) {
#if PROTOCOL == PROTOCOL_UART
    uart_setup();
    uart_receiver_loop();
#elif PROTOCOL == PROTOCOL_I2C
    i2c_receiver_setup();
    i2c_receiver_loop();
#else
    spi_setup(true);
    spi_receiver_loop();
#endif
}

static const char *protocol_name(void) {
    switch (PROTOCOL) {
        case PROTOCOL_UART: return "uart";
        case PROTOCOL_I2C: return "i2c";
        default: return "spi";
    }
}

int main(void) {
    stdio_init_all();

    gpio_init(LED_PIN);
    gpio_set_dir(LED_PIN, GPIO_OUT);

    gpio_init(ROLE_PIN);
    gpio_set_dir(ROLE_PIN, GPIO_IN);
    gpio_pull_up(ROLE_PIN);
    sleep_ms(10);  // プルアップで電圧が上がりきるのを待つ
    bool receiver = !gpio_get(ROLE_PIN);

    sleep_ms(2000);  // USB のシリアルを開くまでの猶予(最初の表示を見逃さないため)
    printf("05-comm: protocol=%s role=%s\n", protocol_name(), receiver ? "receiver" : "sender");

    if (receiver) {
        run_receiver();
    } else {
        run_sender();
    }
}
