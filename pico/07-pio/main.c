// 07-pio: PIO(プログラムできる入出力の回路)で、LED の点滅と UART の送受信を自作する。
//
// 配線は 01 と同じ(Debug Probe の D ポートと U ポート)。追加の配線はいらない。
// GP0 と GP1 は、01〜06 ではハードウェアの UART0 が使っていた。この 07 では、そこを PIO の UART で動かす。
// そのため printf のログは Pico の USB の COM ポートに出し、Debug Probe の COM ポートには PIO が出した文字が出る。
//
// どの課題を動かすかは MODE で切り替える。
//
// 「TODO(課題 N)」の箇所を自分で実装する。.pio ファイルにも TODO がある。課題の順番・確かめ方・ヒントは README.md を参照。
// TODO のままでもビルドは通る(LED も UART も動かない)。

#include <stdio.h>

#include "pico/stdlib.h"
#include "hardware/clocks.h"
#include "hardware/pio.h"

// ビルドのときに .pio ファイルから作られるヘッダー(build/ の中にできる)
#include "blink.pio.h"
#include "uart_rx.pio.h"
#include "uart_tx.pio.h"

#define MODE_BLINK   1  // 課題 1
#define MODE_UART_TX 2  // 課題 2
#define MODE_ECHO    3  // 課題 3
#define MODE MODE_BLINK

#define LED_PIN PICO_DEFAULT_LED_PIN

// PIO の UART。Debug Probe の U ポートにつながっているピンを使う。
#define PIO_UART_TX_PIN 0  // Debug Probe の RX(黄)へ
#define PIO_UART_RX_PIN 1  // Debug Probe の TX(オレンジ)から
#define PIO_UART_BAUD   115200

// ---------------------------------------------------------------------------
// 課題 1:LED の点滅
// ---------------------------------------------------------------------------

// TODO(課題 1):ステートマシン sm を、blink プログラム(offset から書き込み済み)で動かす。
//   ・pin を PIO につなぎ、出力にする
//   ・SET 命令で動かすピンを pin にする
//   ・PIO のクロックを、システムクロック(125 MHz)の 65535 分の 1(約 1907 Hz)にする
//   ・設定を反映して、動かし始める
static void blink_init(PIO pio, uint sm, uint offset, uint pin) {
    (void)pio;
    (void)sm;
    (void)offset;
    (void)pin;
}

// ---------------------------------------------------------------------------
// 課題 2:UART の送信
// ---------------------------------------------------------------------------

// TODO(課題 2):ステートマシン sm を、uart_tx プログラムで動かす。
//   ・pin を先に High(UART の何もしていない状態)にしてから、出力にする
//   ・OUT 命令と side-set で動かすピンを、どちらも pin にする
//   ・OUT で下の桁から出すよう、右シフトにする(自動の pull はしない)
//   ・PIO のクロックを、1 ビットの長さの 8 分の 1(システムクロック ÷ (8 × baud))にする
static void uart_tx_init(PIO pio, uint sm, uint offset, uint pin, uint baud) {
    (void)pio;
    (void)sm;
    (void)offset;
    (void)pin;
    (void)baud;
}

// TODO(課題 2):1 文字を TX FIFO に入れる(FIFO がいっぱいなら空くまで待つ)。
static void uart_tx_putc(PIO pio, uint sm, char c) {
    (void)pio;
    (void)sm;
    (void)c;
}

static void uart_tx_puts(PIO pio, uint sm, const char *s) {
    while (*s) {
        uart_tx_putc(pio, sm, *s++);
    }
}

// ---------------------------------------------------------------------------
// 課題 3:UART の受信
// ---------------------------------------------------------------------------

// TODO(課題 3):ステートマシン sm を、uart_rx プログラムで動かす。
//   ・pin を入力にし、PIO につなぎ、プルアップを有効にする
//   ・IN 命令で読むピンを pin にする
//   ・IN で読んだビットを右シフトでため、8 ビットたまったら自動で RX FIFO に入れる(自動 push)
//   ・クロックは課題 2 と同じ
static void uart_rx_init(PIO pio, uint sm, uint offset, uint pin, uint baud) {
    (void)pio;
    (void)sm;
    (void)offset;
    (void)pin;
    (void)baud;
}

// TODO(課題 3):RX FIFO から 1 文字を取り出して返す(届くまで待つ)。
//   8 ビットが 32 ビットのどこに入っているかに注意する。
static char uart_rx_getc(PIO pio, uint sm) {
    (void)pio;
    (void)sm;
    sleep_ms(1000);  // 仮:TODO の間は 1 秒ごとに '?' を返す
    return '?';
}

// ---------------------------------------------------------------------------

static void run_blink(void) {
    PIO pio = pio0;
    uint offset = pio_add_program(pio, &blink_program);  // 命令を PIO の命令メモリに書き込む
    uint sm = pio_claim_unused_sm(pio, true);            // 空いているステートマシンを 1 つ借りる
    printf("blink: sm=%u offset=%u\n", sm, offset);

    blink_init(pio, sm, offset, LED_PIN);

    // ここから先、CPU は何もしない。LED は PIO だけで点滅し続ける。
    while (true) {
        printf("CPU is idle\n");
        sleep_ms(2000);
    }
}

static void run_uart_tx(void) {
    PIO pio = pio0;
    uint offset = pio_add_program(pio, &uart_tx_program);
    uint sm = pio_claim_unused_sm(pio, true);
    printf("uart_tx: sm=%u offset=%u\n", sm, offset);

    uart_tx_init(pio, sm, offset, PIO_UART_TX_PIN, PIO_UART_BAUD);

    uint32_t count = 0;
    while (true) {
        char text[40];
        snprintf(text, sizeof(text), "hello from PIO %lu\r\n", (unsigned long)count++);
        uart_tx_puts(pio, sm, text);
        printf("sent: %s", text);
        sleep_ms(1000);
    }
}

static void run_echo(void) {
    PIO pio = pio0;
    uint tx_offset = pio_add_program(pio, &uart_tx_program);
    uint tx_sm = pio_claim_unused_sm(pio, true);
    uint rx_offset = pio_add_program(pio, &uart_rx_program);
    uint rx_sm = pio_claim_unused_sm(pio, true);
    printf("echo: tx sm=%u offset=%u, rx sm=%u offset=%u\n", tx_sm, tx_offset, rx_sm, rx_offset);

    uart_tx_init(pio, tx_sm, tx_offset, PIO_UART_TX_PIN, PIO_UART_BAUD);
    uart_rx_init(pio, rx_sm, rx_offset, PIO_UART_RX_PIN, PIO_UART_BAUD);
    uart_tx_puts(pio, tx_sm, "type something:\r\n");

    while (true) {
        char c = uart_rx_getc(pio, rx_sm);
        printf("rx: 0x%02x '%c'\n", (uint8_t)c, (c >= 0x20 && c < 0x7f) ? c : '.');
        uart_tx_putc(pio, tx_sm, c);  // 受け取った文字を、そのまま送り返す(エコー)
        if (c == '\r') {
            uart_tx_putc(pio, tx_sm, '\n');
        }
        gpio_put(LED_PIN, !gpio_get(LED_PIN));
    }
}

int main(void) {
    stdio_init_all();

    sleep_ms(2000);  // USB のシリアルを開くまでの猶予(最初の表示を見逃さないため)
    printf("07-pio: mode=%d\n", MODE);

#if MODE == MODE_BLINK
    run_blink();  // LED は PIO が動かすので、ここでは gpio_init しない
#else
    gpio_init(LED_PIN);
    gpio_set_dir(LED_PIN, GPIO_OUT);
#if MODE == MODE_UART_TX
    run_uart_tx();
#else
    run_echo();
#endif
#endif
}
