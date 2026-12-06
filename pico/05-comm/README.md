# 05-comm: Pico 2 枚で通信

Pico 2 枚を線でつなぎ、片方(**送り手**)からもう片方(**受け手**)へ数を送る。送り方は、組み込みでよく使う **UART**・**I2C**・**SPI** の 3 通り。それぞれを、送る側と受ける側の両方とも自分で書く。

組み込み特有の部分(各通信の設定、送る・受け取る処理)は、[main.c](main.c) の `TODO` として空けてある。**自分で調べて実装する**。役割の切り替えや表示など、それ以外の部分は書いてある。

ヒントは課題ごとに 2 段階ある。まず「調べる場所」だけを見て、詰まったら折りたたみの「答えに近いヒント」を開く。

## 3 つの通信の違い(先に全体をつかむ)

| | UART(課題 1) | I2C(課題 2) | SPI(課題 3) |
|---|---|---|---|
| 信号線(GND 以外) | 1 本(片方向なら) | 2 本(SDA・SCL) | 4 本(SCK・TX・RX・CS) |
| タイミングの合わせ方 | 前もって速さを決めておく | 送り手がクロック(SCL)を出す | 送り手がクロック(SCK)を出す |
| 相手の選び方 | 1 対 1 | 住所(アドレス)で選ぶ。2 本の線に何台もつなげる | 相手ごとに CS の線を 1 本ずつ引く |
| よく使う場面 | PC とのログ(01 から使っている)、GPS など | 温度センサー、OLED など、遅くてよい部品をたくさん | SD カード、液晶、フラッシュメモリなど、速さが欲しい部品 |

## 準備

### 2 枚の役割

2 枚には**同じプログラム**を書き込む。GP22 を GND につないだほうが受け手になる。

| | Pico A(送り手) | Pico B(受け手) |
|---|---|---|
| Debug Probe | つなぐ(D ポートと U ポート、01 と同じ) | つながない |
| 書き込み方 | `Flash Pico Project (SWD)` か `F5` | BOOTSEL ボタンを押しながら USB につなぎ、出てきた `RPI-RP2` ドライブに `build\comm.uf2` をコピー |
| ログの見方 | Debug Probe の COM ポート | Pico B の USB の COM ポート(「USB シリアル デバイス」がもう 1 つ増える) |
| GP22(29 番ピン) | 何もつながない | 隣の GND(28 番ピン)とジャンパーワイヤでつなぐ |

受け手のほうをデバッガで調べたいときは、Debug Probe を Pico B につなぎ替えるか、GP22 のジャンパーを付け替えて役割を入れ替える(同じプログラムなので、書き込み直さなくてよい)。

`PROTOCOL` を変えたら、**2 枚とも**書き込み直す。

### 配線

2 枚の Pico を、ブレッドボードに並べて挿す(1 枚に 1 つのブレッドボードでもよい)。どちらも USB で PC につなぐ。課題ごとに配線を足していき、前の課題の線は挿したままでよい(使っていない線は何もしない)。

| 課題 | 信号 | Pico A(送り手) | | Pico B(受け手) |
|---|---|---|---|---|
| 共通 | GND | GND(38 番ピン) | ─ | GND(38 番ピン) |
| 1 | UART | GP4 / UART1 TX(6 番ピン) | → | GP5 / UART1 RX(7 番ピン) |
| 2 | I2C SDA | GP8(11 番ピン) | ─ | GP8(11 番ピン) |
| 2 | I2C SCL | GP9(12 番ピン) | ─ | GP9(12 番ピン) |
| 3 | SPI SCK | GP18(24 番ピン) | → | GP18(24 番ピン) |
| 3 | SPI CS | GP17(22 番ピン) | → | GP17(22 番ピン) |
| 3 | SPI 送り手 → 受け手 | GP19 / SPI0 TX(25 番ピン) | → | GP16 / SPI0 RX(21 番ピン) |
| 3 | SPI 受け手 → 送り手 | GP16 / SPI0 RX(21 番ピン) | ← | GP19 / SPI0 TX(25 番ピン) |

- 矢印は信号の向き。`─` は向きが決まっていない(両方が使う)線。
- UART と SPI のデータの線は、TX(送る)を相手の RX(受ける)につなぐので**交差**する。01 の Debug Probe の U ポートと同じ考え方。
- **GND は必ずつなぐ**。電圧は「GND との差」で決まるので、GND がそろっていないと、High と Low を正しく伝えられない。

### 最初の確認

1. VS Code で **このフォルダ(`pico/05-comm`)を開く**。
2. `TODO` のまま、2 枚に書き込む。Pico A のログに `05-comm: protocol=uart role=sender` と `send: count=1` …、Pico B のログに `role=receiver` が出ることを確かめる(まだ何も届かない)。
3. 起動の 2 秒後に最初の行が出る。見逃したら、Pico の USB を挿し直す。

## 調べる場所(全課題共通)

| 資料 | 場所 | 何が分かるか |
|---|---|---|
| SDK のヘッダー | `%USERPROFILE%\.pico-sdk\sdk\2.3.1\src\rp2_common\` の `hardware_uart\include\hardware\uart.h`、`hardware_i2c\include\hardware\i2c.h`、`hardware_spi\include\hardware\spi.h`、`pico_i2c_slave\include\pico\i2c_slave.h` | 各通信の関数と、その説明 |
| SDK のドキュメント | [hardware_uart](https://www.raspberrypi.com/documentation/pico-sdk/hardware.html#group_hardware_uart)、[hardware_i2c](https://www.raspberrypi.com/documentation/pico-sdk/hardware.html#group_hardware_i2c)、[hardware_spi](https://www.raspberrypi.com/documentation/pico-sdk/hardware.html#group_hardware_spi) | 上と同じ内容を、Web で読みやすくしたもの |
| 公式のサンプル | [pico-examples](https://github.com/raspberrypi/pico-examples) の `uart/hello_uart`、`i2c/slave_mem_i2c`、`spi/spi_master_slave` | 動く完全な例 |
| RP2040 データシート | [RP2040 Datasheet](https://datasheets.raspberrypi.com/rp2040/rp2040-datasheet.pdf) の UART・I2C・SPI の節(4.2〜4.4 前後)と、GPIO の Function Select の表 | どのピンでどの通信が使えるか、ハードウェアの仕組み |

どのピンが UART1 や I2C0 になれるかは、データシートの Function Select の表か、[Pico のピン配置図](https://datasheets.raspberrypi.com/pico/Pico-R3-A4-Pinout.pdf)で確かめられる。

## 課題 1:UART で送る

`PROTOCOL` は `PROTOCOL_UART` のまま。`uart_setup()`、`uart_send_text()`、`uart_read_char()` を実装する。

**できたら**:Pico B のログに、500 ms ごとに `recv: count=1`、`recv: count=2` … と出る。

**確かめること**
1. UART にはクロックの線がない。それでも受け手が 1 ビットずつ正しく区切れるのはなぜかを考える。
2. Pico B だけ `UART_BAUD` を `9600` にして書き込む。ログがどうなるかを見たら、元に戻す。
3. 送り手の TX の線を抜いて、また挿す。受け手はどうなるか(途中から正しく読めるようになるか)を見る。
4. デバッガで止めて、XPERIPHERALS の `IO_BANK0` → `GPIO4_CTRL` の `FUNCSEL` が UART(2)になっているかを見る。

<details>
<summary>答えに近いヒント</summary>

- 使う関数は `uart_init`、`gpio_set_function`(`GPIO_FUNC_UART`)、`uart_puts`、`uart_is_readable`、`uart_getc`。
- `uart_getc` は、文字が届くまで待つ。待たずに -1 を返すため、先に `uart_is_readable` で届いているかを確かめる。
- `uart_getc` は `char` を返す。`char` が符号付きの環境だと 0x80 以上の値が負になり、-1(届いていない)と区別できなくなるので、`(uint8_t)` にしてから返す。
- GP4 と GP5 は、UART1 の TX と RX になれるピン。UART0 ではない(`UART_ID` が `uart1` なのはそのため)。

</details>

<details>
<summary>答えと解説(できてから、または答え合わせに開く)</summary>

**答え**

```c
static void uart_setup(void) {
    uart_init(UART_ID, UART_BAUD);                   // UART1 を 115200 bps で使う
    gpio_set_function(UART_TX_PIN, GPIO_FUNC_UART);  // GP4 を UART につなぐ(FUNCSEL = 2)
    gpio_set_function(UART_RX_PIN, GPIO_FUNC_UART);  // GP5 も
}

static void uart_send_text(const char *text) {
    uart_puts(UART_ID, text);
}

static int uart_read_char(void) {
    if (!uart_is_readable(UART_ID)) {
        return -1;                                   // まだ何も届いていない
    }
    return (uint8_t)uart_getc(UART_ID);
}
```

**解説 1:クロックなしで区切れる理由(確かめること 1)**

`c`(0x63 = 2 進数で 0110 0011)を 1 文字送るときの TX の線を、**タイミング図**で表すと次のようになる。横は時間で、上の線(`‾`)が High、下の線(`_`)が Low。1 マスが 1 ビット(115200 bps なら約 8.7 µs)。

```
       何もない  開始  1   1   0   0   0   1   1   0   停止  何もない
High ‾‾‾‾‾‾‾‾‾|___|‾‾‾‾‾‾‾|___________|‾‾‾‾‾‾‾|___|‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾
                   ←  データ 8 ビット(下の桁から送る) →
```

- 何も送っていないときは High。
- 送る前に、必ず 1 ビット分だけ Low にする(**開始ビット**)。受け手は、この High→Low を合図に時計をスタートさせ、そこから 1 ビット分ずつの時間で区切って読む。
- 最後に 1 ビット分 High にする(**停止ビット**)。次の文字の開始ビットを見分けられるようにするため。
- 1 文字に 10 ビット使うので、115200 bps では 1 秒に約 11520 文字。

つまり「1 ビットが何 µs か」を、送り手と受け手が**前もって決めておく**(これが 115200 という値)ことで、クロックの線を省いている。

**解説 2:速さが合わないと(確かめること 2)**

受け手が 9600 bps だと、1 ビットを約 104 µs と思って読むので、115200 bps で送られた 10 ビット以上をまとめて 1 ビットと見てしまう。意味のない文字が出たり、何も出なかったりする。UART でつなぐときは、**速さ・データのビット数・停止ビット**の 3 つを両方でそろえる(SDK の既定は 8 ビット・パリティなし・停止ビット 1、よく「8N1」と書く)。

**解説 3:途中から挿しても読める(確かめること 3)**

線を挿した瞬間に文字の途中だと、その文字は崩れる。ただし、何も送っていない時間(High)が続いたあとの開始ビットで、受け手はまた正しく区切り始める。`main.c` は 1 行ずつ `\n` で区切っているので、崩れるのは 1 行だけで済む。

</details>

## 課題 2:I2C で送る

`PROTOCOL` を `PROTOCOL_I2C` にして、2 枚とも書き込み直す。I2C では、送り手を**マスター**(通信を始める側)、受け手を**スレーブ**(住所で呼ばれて答える側)と呼ぶ。`i2c_setup_pins()`、`i2c_slave_handler()`、`i2c_receiver_setup()` の TODO、`i2c_sender_send()` を実装する。

**できたら**:Pico A のログに `send: count=1 result=4`、Pico B のログに `recv: count=1` … と出る。

**確かめること**
1. Pico B の USB を抜いて(電源を切って)、Pico A の `result` がどう変わるかを見る。I2C の送り手は、相手がいないことをどうやって知るのかを考える。
2. Pico B だけ `I2C_ADDR` を別の値にして書き込み、何が起きるかを見たら、元に戻す。
3. SDA と SCL にプルアップが要る理由を、I2C のピンの電気的な作り(**オープンドレイン**)から考える。
4. 4 バイトを「下の桁から」送るのはなぜか、受け手ではどう組み立て直すかを考える。

<details>
<summary>答えに近いヒント</summary>

- ピンの準備:`i2c_init`、`gpio_set_function`(`GPIO_FUNC_I2C`)、`gpio_pull_up`。
- 受け手:`i2c_slave_init(I2C_ID, I2C_ADDR, &i2c_slave_handler)`。呼ばれる関数の中では、`i2c_get_read_available` で届いているバイト数を見て、`i2c_read_byte_raw` で 1 バイトずつ読む。
- 送り手:`i2c_write_blocking(I2C_ID, I2C_ADDR, buf, 4, false)`。戻り値は送れたバイト数。相手が答えなかったときは `PICO_ERROR_GENERIC`(-1)。
- 4 バイトへの分け方:`(uint8_t)count`、`(uint8_t)(count >> 8)`、… 。組み立ては `buf[0] | (buf[1] << 8) | …`。
- 受け手の関数は割り込みの中で呼ばれる。`printf` は `i2c_receiver_loop()` に任せてある(02 と同じ形)。

</details>

<details>
<summary>答えと解説(できてから、または答え合わせに開く)</summary>

**答え**

```c
static void i2c_setup_pins(void) {
    i2c_init(I2C_ID, I2C_BAUD);
    gpio_set_function(I2C_SDA_PIN, GPIO_FUNC_I2C);
    gpio_set_function(I2C_SCL_PIN, GPIO_FUNC_I2C);
    gpio_pull_up(I2C_SDA_PIN);
    gpio_pull_up(I2C_SCL_PIN);
}

static void i2c_slave_handler(i2c_inst_t *i2c, i2c_slave_event_t event) {
    switch (event) {
        case I2C_SLAVE_RECEIVE:                  // データが届いた
            while (i2c_get_read_available(i2c) > 0) {
                uint8_t b = i2c_read_byte_raw(i2c);
                if (i2c_rx_len < sizeof(i2c_rx_buf)) {   // 多すぎる分は読み捨てる
                    i2c_rx_buf[i2c_rx_len++] = b;
                }
            }
            break;
        case I2C_SLAVE_FINISH:                   // 送り手が送り終えた(STOP)
            if (i2c_rx_len == sizeof(i2c_rx_buf)) {
                i2c_received_count = (uint32_t)i2c_rx_buf[0]
                                   | ((uint32_t)i2c_rx_buf[1] << 8)
                                   | ((uint32_t)i2c_rx_buf[2] << 16)
                                   | ((uint32_t)i2c_rx_buf[3] << 24);
                i2c_received = true;
            }
            i2c_rx_len = 0;                      // 次の受け取りに備える
            break;
        default:                                 // I2C_SLAVE_REQUEST(送り手が読みに来た)は使わない
            break;
    }
}

static void i2c_receiver_setup(void) {
    i2c_setup_pins();
    i2c_slave_init(I2C_ID, I2C_ADDR, &i2c_slave_handler);
}

static void i2c_sender_send(uint32_t count) {
    uint8_t buf[4] = {
        (uint8_t)count, (uint8_t)(count >> 8), (uint8_t)(count >> 16), (uint8_t)(count >> 24),
    };
    int result = i2c_write_blocking(I2C_ID, I2C_ADDR, buf, sizeof(buf), false);
    printf("send: count=%lu result=%d\n", (unsigned long)count, result);
}
```

**解説 1:I2C の 1 回のやりとり(確かめること 1・2)**

1 回の `i2c_write_blocking` で線の上を流れるものを、左から右へ時間の順に並べた図。`[ ]` の 1 つが 1 つの区切りで、下の行はその区切りで SDA を動かしている側。

```
[START] [住所 0x17 + 書く(0)] [ACK] [データ 1] [ACK] [データ 2] [ACK] [データ 3] [ACK] [データ 4] [ACK] [STOP]
 送り手        送り手          受け手   送り手    受け手                                               送り手
```

- **START**:SCL が High のまま SDA を Low にする。「これから始める」という合図で、線につながっている全員が聞き始める。
- **住所**:7 ビットの住所と、読むか書くかの 1 ビット。自分の住所だと分かった受け手だけが答える。
- **ACK**:9 個目のクロックで、受け手が SDA を Low にして「受け取った」と返す。誰も Low にしなければ **NACK**(返事なし)。
- **STOP**:SCL が High のまま SDA を High にする。受け手の `I2C_SLAVE_FINISH` はここで呼ばれる。

Pico B の電源を切ったり住所を変えたりすると、住所の後の ACK を返す相手がいない。送り手はそこで止めて STOP を出し、`i2c_write_blocking` は `PICO_ERROR_GENERIC`(-1)を返す。I2C の送り手が相手の有無を知る方法は、この ACK だけ。

**解説 2:プルアップが要る理由(確かめること 3)**

I2C のピンは、Low にすることはできるが、High を出すことはしない(**オープンドレイン**)。線を High にしているのはプルアップで、各機器は「線を Low に引っ張る」か「手を離す」かしかしない。こうしておくと、受け手が ACK のために SDA を Low にするのと、送り手が High のつもりで手を離しているのがぶつかっても、ショートしない。何台もの機器が 2 本の線を共有できるのは、この仕組みのため。

プルアップがないと、手を離しても線が High に戻らない。02 のタクトスイッチと同じ理屈。ここでは両方の Pico の内部プルアップ(50〜80 kΩ 程度)を使っている。内部プルアップは弱いので、線が High に戻るまでに時間がかかる。100 kHz で短い線なら動くが、400 kHz 以上や長い線では、外付けの抵抗(4.7 kΩ 前後)を SDA・SCL と 3.3 V の間に入れる。

**解説 3:バイトの並べ方(確かめること 4)**

32 ビットの数を 1 バイトずつ送るとき、どちらの端から送るかは、送り手と受け手で決めておく約束にすぎない。ここでは下の桁から送った(**リトルエンディアン**。RP2040 のメモリ上の並びと同じ)。受け手では、`buf[1]` を 8 ビット、`buf[2]` を 16 ビット左にずらして OR し、元の 32 ビットに戻している。`(uint32_t)` を付けるのは、`uint8_t` のまま 24 ビットずらすと `int` で計算され、0x80 以上の値で符号の問題が起きるため。

</details>

## 課題 3:SPI で送り、同時に返事を受け取る

`PROTOCOL` を `PROTOCOL_SPI` にして、2 枚とも書き込み直す。`spi_setup()`、`spi_sender_send()`、`spi_receiver_loop()` を実装する。SPI では、送り手が 1 ビット送るたびに、受け手からも 1 ビットが返ってくる(**全二重**)。

**できたら**:Pico A のログに `send=5 reply=4`、Pico B のログに `recv=5 (replied 4)` のように出る。**返事は、1 つ前に送った値**になる。

**確かめること**
1. 返事が「今送った値」ではなく「1 つ前の値」になるのはなぜかを、SPI でビットが行き来する仕組みから考える。
2. 1 回に 1 バイトだけ送るようにしているのはなぜか。4 バイト送るようにした場合、Pico B を Pico A より後に起動すると何が起きうるかを考える(ヒント:UART の開始ビットや I2C の START にあたる、区切りの合図は何か)。
3. `SPI_BAUD` を 1 MHz から 10 MHz に上げても動くかを試す(2 枚とも書き込み直す)。
4. CS の線を抜くと、受け手はどうなるかを見る。

<details>
<summary>答えに近いヒント</summary>

- 準備:`spi_init`、`spi_set_format`、`spi_set_slave`、`gpio_set_function`(`GPIO_FUNC_SPI`)を 4 本のピンに。CS も SPI の機能につなぐと、送り手のハードウェアが自動で CS を Low にする。
- クロックの形は 2 枚でそろえる。`spi_set_format(SPI_ID, 8, SPI_CPOL_1, SPI_CPHA_1, SPI_MSB_FIRST)` にする(受け手が RP2040 のとき、`CPHA_0` だとバイトごとに CS を High に戻す必要があり、扱いにくい)。
- 送り手:`spi_write_read_blocking(SPI_ID, &tx, &rx, 1)`。送る 1 バイトと、受け取る 1 バイトの置き場所を渡す。
- 受け手も同じ関数を使う。受け手のときは、送り手がクロックを出すまで待つ。返す値は、この関数を呼ぶ**前に**決まっている必要がある。

</details>

<details>
<summary>答えと解説(できてから、または答え合わせに開く)</summary>

**答え**

```c
static void spi_setup(bool receiver) {
    spi_init(SPI_ID, SPI_BAUD);
    spi_set_format(SPI_ID, 8, SPI_CPOL_1, SPI_CPHA_1, SPI_MSB_FIRST);
    spi_set_slave(SPI_ID, receiver);                 // 受け手ならスレーブにする
    gpio_set_function(SPI_RX_PIN, GPIO_FUNC_SPI);
    gpio_set_function(SPI_CSN_PIN, GPIO_FUNC_SPI);
    gpio_set_function(SPI_SCK_PIN, GPIO_FUNC_SPI);
    gpio_set_function(SPI_TX_PIN, GPIO_FUNC_SPI);
}

static void spi_sender_send(uint32_t count) {
    uint8_t tx = (uint8_t)count;
    uint8_t rx = 0;
    spi_write_read_blocking(SPI_ID, &tx, &rx, 1);   // 1 バイト送り、同時に 1 バイト受け取る
    printf("send=%u reply=%u\n", tx, rx);
}

static void spi_receiver_loop(void) {
    uint8_t reply = 0;                              // 次に返す値(最初は 0)
    while (true) {
        uint8_t rx = 0;
        spi_write_read_blocking(SPI_ID, &reply, &rx, 1);   // 送り手がクロックを出すまで待つ
        printf("recv=%u (replied %u)\n", rx, reply);
        gpio_put(LED_PIN, !gpio_get(LED_PIN));
        reply = rx;                                 // 次は、今受け取った値を返す
    }
}
```

**解説 1:SPI でビットが行き来する仕組み(確かめること 1)**

2 枚の Pico の中には、それぞれ 8 ビットの箱(シフトレジスタ)がある。SCK が 1 回動くたびに、送り手の箱から 1 ビットが受け手へ、受け手の箱から 1 ビットが送り手へ、**同時に**押し出される。8 回で、2 つの箱の中身がちょうど入れ替わる。

次は、2 つの箱と線のつながりを表した**構成図**。`[ ]` が箱(中の数は、転送を始める前に入っている値)、矢印がビットの流れる向き。

```
   送り手の箱 [送る値 5]  ── TX → RX ──▶  受け手の箱 [返す値 4]
            ▲                                      │
            └────────── RX ← TX ───────────────────┘
                 SCK 8 回で中身が入れ替わる
```

受け手が返す値は、クロックが始まる前に箱に入れておく必要がある。そのとき受け手は、これから送られてくる値をまだ知らない。だから返せるのは、せいぜい「前に受け取った値」から作ったものになる。SPI のセンサーなどで「1 回目に読みたい番地を送り、2 回目の転送で値を受け取る」という使い方が多いのは、このため。

**解説 2:区切りの合図(確かめること 2)**

UART には開始ビット、I2C には START があり、受け手は途中から聞き始めても区切りを見つけられる。SPI でバイトの区切りを決めるのは、**CS が Low になってからのクロックの数**だけ。この答えでは 1 回に 1 バイトなので、受け手は 8 クロックごとに 1 つの値として受け取ればよく、ずれようがない。

4 バイト送る場合、受け手のプログラムが「4 バイトで 1 つの数」と数えて区切るので、受け手が送りの途中で起動すると、前の数の 3 バイト目からを 1 つの数として組み立ててしまうことがある。CS が High に戻ったことを受け手のプログラムが見て、区切り直す必要がある。

**解説 3:速さ(確かめること 3)**

SPI では、送り手がクロックを出し、受け手はそれに合わせるだけなので、速くしやすい。RP2040 の SPI は、送り手なら数十 MHz まで出せる。受け手(スレーブ)のときは、自分のクロックの 12 分の 1 まで(125 MHz なら約 10 MHz)という制限がデータシートにある。ブレッドボードとジャンパーワイヤでは、線が長く、10 MHz あたりから波形が崩れて読み違えることもある。

**解説 4:CS の役割(確かめること 4)**

CS(Chip Select)は「今からあなたと話す」という合図で、Low のときだけ受け手は SCK に反応する。1 台の送り手に何台もの受け手をつなぐときは、SCK・TX・RX は共有し、CS だけを受け手ごとに 1 本ずつ引く。CS を抜くと、受け手は自分が呼ばれたと分からず、何も受け取らない(Pico B の表示が止まる)。

**3 つのまとめ**

| | UART | I2C | SPI |
|---|---|---|---|
| 区切りの合図 | 開始ビット | START / STOP | CS |
| 相手がいるか分かるか | 分からない(送りっぱなし) | 分かる(ACK) | 分からない(返ってくる値で判断するしかない) |
| 速さの目安 | 〜数 Mbps | 100 kHz・400 kHz・1 MHz | 〜数十 MHz |

</details>

## 分かったら次へ

- UART で、受け手からも送り返す(GP4 と GP5 を交差させてもう 1 本つなぐ)。送った数がそのまま返ってくるか、1 往復に何 ms かかるかを測る。
- I2C で、送り手が受け手から読む(`i2c_read_blocking` と、受け手の `I2C_SLAVE_REQUEST`)。受け手の温度センサー(03)の値を、送り手が読みに行く。
- 次は [06 Pico をロジックアナライザにする](../06-logic-analyzer/README.md)。ここで送った信号を、実際に目で見る。
