# 06-logic-analyzer: Pico をロジックアナライザにする

**ロジックアナライザ**は、複数の信号線の High / Low を細かい時間ごとに記録して、波形として見せる道具。05 で送った UART・I2C・SPI の信号が、実際にどんな形で線の上を流れているかを、自分で作ったロジックアナライザで見る。

作るものは単純で、「ピンを何万回も読んでメモリにためる → 文字にして PC へ送る」だけ。波形の表示と、波形から UART などの中身を読み解く部分は、PC の無料ソフト **PulseView**(sigrok というプロジェクトのソフト)に任せる。

組み込み特有の部分(ピンの設定、速く読んでためる処理、トリガー、出力の形式)は、[main.c](main.c) の `TODO` として空けてある。**自分で調べて実装する**。まとめの表示やボタンの処理など、それ以外の部分は書いてある。

ヒントは課題ごとに 2 段階ある。まず「調べる場所」だけを見て、詰まったら折りたたみの「答えに近いヒント」を開く。

## 全体の流れ(データの流れ図)

データがどこからどこへ流れるかを表した**データの流れ図**。四角が機器やソフト、矢印がデータの流れで、矢印の横の文字が流れるものを表す。

```mermaid
flowchart LR
    B["Pico B<br/>05-comm の送り手"] -- "UART・I2C・SPI の信号<br/>(ジャンパーワイヤ 6 本)" --> A["Pico A<br/>06-logic-analyzer<br/>読んでメモリにためる"]
    A -- "VCD 形式の文字<br/>(UART → Debug Probe)" --> M["PC のシリアルモニター"]
    M -- "コピーしてファイルに保存" --> P["PulseView<br/>波形を表示・中身を読み解く"]
```

この図から、Pico A がするのは「ためて文字で送る」までで、波形を描くのは PC 側だと分かる。

## 準備

### 2 枚の役割

| | Pico A(ロジックアナライザ) | Pico B(信号を出す側) |
|---|---|---|
| プログラム | この `06-logic-analyzer` | `05-comm`(送り手として動かす) |
| Debug Probe | つなぐ(01 と同じ) | つながない |
| 書き込み方 | `Flash Pico Project (SWD)` か `F5` | 05 と同じく BOOTSEL で `comm.uf2` をコピー |
| その他 | 02 のタクトスイッチ SW1(GP14)を使う | **GP22 と GND のジャンパーを外す**(送り手になる) |

05 で Pico B を受け手にしていた場合は、GP22 のジャンパーを外すだけで送り手になる(書き込み直さなくてよい)。見たい通信の `PROTOCOL` にした `comm.uf2` を、そのつど Pico B に書き込む。

### 配線

まず、**05 の配線を GND 以外すべて外す**(Pico A の GP4〜GP5 などに、05 の線が残っていると信号がぶつかる)。そのうえで、Pico B の 6 本の信号を Pico A の 6 本の入力につなぐ。この配線は 3 つの通信で共通なので、一度つなげば `PROTOCOL` を変えてもつなぎ替えなくてよい。

| チャンネル | Pico A(ロジックアナライザ) | | Pico B(05 の送り手) | 見る信号 |
|---|---|---|---|---|
| CH0 | GP2(4 番ピン) | ← | GP4(6 番ピン) | UART TX |
| CH1 | GP3(5 番ピン) | ← | GP8(11 番ピン) | I2C SDA |
| CH2 | GP4(6 番ピン) | ← | GP9(12 番ピン) | I2C SCL |
| CH3 | GP5(7 番ピン) | ← | GP18(24 番ピン) | SPI SCK |
| CH4 | GP6(9 番ピン) | ← | GP19(25 番ピン) | SPI TX(MOSI) |
| CH5 | GP7(10 番ピン) | ← | GP17(22 番ピン) | SPI CS |
| GND | GND(38 番ピン) | ─ | GND(38 番ピン) | |

矢印は信号の向き(Pico B が出し、Pico A が読む)。Pico A の 8 番ピンは GND なので、CH3(7 番)と CH4(9 番)の間を 1 つ飛ばす。

### PulseView を入れる

[sigrok のダウンロードのページ](https://sigrok.org/wiki/Downloads)から、PulseView の Windows 版を入れる。この課題では、ファイルを読み込むだけなので、ロジックアナライザ用のドライバーなどは入れなくてよい。

### 最初の確認

1. VS Code で **このフォルダ(`pico/06-logic-analyzer`)を開く**。
2. `TODO` のまま Pico A に書き込む。Debug Probe の COM ポートに `06-logic-analyzer: CH0-CH5 = GP2-GP7` と `press SW1 or send Enter to capture` が出ることを確かめる。
3. SW1 を押すか、シリアルモニターから Enter を送ると、`captured ...` とまとめが出る(まだ何も読んでいないので、`edges=0` になる)。
4. この 06 の出力は UART(Debug Probe)にだけ出る。Pico A の USB からは出ない(理由は課題 1 の解説)。

## 調べる場所(全課題共通)

| 資料 | 場所 | 何が分かるか |
|---|---|---|
| SDK のヘッダー(GPIO) | `%USERPROFILE%\.pico-sdk\sdk\2.3.1\src\rp2_common\hardware_gpio\include\hardware\gpio.h` | ピンをまとめて読む関数、プルを外す関数 |
| SDK のヘッダー(割り込みを止める) | `...\src\rp2_common\hardware_sync\include\hardware\sync.h` | `save_and_disable_interrupts` など |
| RP2040 データシート | [RP2040 Datasheet](https://datasheets.raspberrypi.com/rp2040/rp2040-datasheet.pdf) の SIO の節(`GPIO_IN`) | 全ピンの状態を 1 回で読めるレジスタ |
| VCD の書き方 | [Wikipedia: Value change dump](https://en.wikipedia.org/wiki/Value_change_dump) | VCD ファイルの形式と例 |
| PulseView の使い方 | [PulseView User Manual](https://sigrok.org/doc/pulseview/unstable/manual.html) | ファイルの読み込み、プロトコルデコーダー(中身を読み解く機能)の付け方 |

## 課題 1:ピンを速く読んでためる

`analyzer_pins_init()`、`read_channels()`、`capture()` を実装する(`capture()` のトリガーの部分は課題 2 で足す)。

**できたら**:Pico B を `PROTOCOL_UART` の送り手にして、SW1 を何回か押す。`captured 65536 samples in ... us (... MS/s ...)` と、`CH0 (GP2): first=1 edges=...` が出る。`edges` が 0 でない回がある(送っている最中に取り込めた回)。

**確かめること**
1. 1 秒に何回読めているか(`MS/s` は 1 秒に何百万回か)を見る。UART の 1 ビット(115200 bps で約 8.7 µs)の間に、何回読めているかを計算する。
2. `analyzer_pins_init()` のプルを外す行を消して、Pico B を `PROTOCOL_I2C` にして試す。CH1・CH2 の `first` がどうなるかを見て、プルを外す理由を考える。
3. 取り込み中に割り込みを止める行を消して、`MS/s` が変わるか、何回か試して比べる。
4. `capture()` で止めて、Disassembly で読んでためるループが何命令かを見る。命令の数と `ns/sample` の関係を考える。

<details>
<summary>答えに近いヒント</summary>

- ピンの準備は `gpio_init`、`gpio_set_dir`、`gpio_disable_pulls`。GP2〜GP7 の 6 本に `for` で同じことをする。
- 全ピンの状態は `gpio_get_all()` で 1 回で読める(bit 0 が GP0、bit 2 が GP2 …)。`>> FIRST_PIN` で GP2 を bit 0 にずらし、`& CHANNEL_MASK` で 6 本分だけ残す。
- 割り込みを止めるのは `uint32_t irq = save_and_disable_interrupts();`、戻すのは `restore_interrupts(irq);`。
- かかった時間は、ためる前後の `time_us_32()` の差(02 の課題 4 と同じく、符号なしの引き算)。

</details>

<details>
<summary>答えと解説(できてから、または答え合わせに開く)</summary>

**答え**

```c
static void analyzer_pins_init(void) {
    for (uint pin = FIRST_PIN; pin < FIRST_PIN + NUM_CHANNELS; pin++) {
        gpio_init(pin);
        gpio_set_dir(pin, GPIO_IN);
        gpio_disable_pulls(pin);   // 見る相手の信号を引っ張らない
    }
}

static inline uint8_t read_channels(void) {
    return (uint8_t)((gpio_get_all() >> FIRST_PIN) & CHANNEL_MASK);
}

static uint32_t capture(void) {
    uint32_t irq = save_and_disable_interrupts();   // 読む間隔が空かないよう、割り込みを止める

    uint32_t start = time_us_32();
    for (int i = 0; i < NUM_SAMPLES; i++) {
        samples[i] = read_channels();
    }
    uint32_t elapsed_us = time_us_32() - start;

    restore_interrupts(irq);
    return elapsed_us;
}
```

**解説 1:どれくらい速く読めるか(確かめること 1・4)**

いつもの Debug ビルドでは、ためるループは 12 命令ほどになり、1 周に 17 クロック前後かかる。125 MHz なら 1 回あたり約 140 ns、1 秒に約 700 万回(7 MS/s)。表示された値と比べてみる。

| 信号 | 1 ビットの長さ | その間に読める回数 |
|---|---|---|
| UART 115200 bps | 約 8.7 µs | 約 60 回 |
| I2C 100 kHz | 10 µs | 約 70 回 |
| SPI 1 MHz | 1 µs | 約 7 回 |

ロジックアナライザでは、見たい信号の一番短い High / Low の**少なくとも 4 倍、できれば 10 倍**の速さで読むのが目安。それより遅いと、短いパルスを読み飛ばしたり、変わった時刻が大きくずれたりする。SPI の 1 MHz はぎりぎりになる。

65536 回ためると、全体で約 9 ms 分になる。UART の 1 行(`count=12\n` の 9 文字)は約 0.8 ms なので、1 回の取り込みに収まる。

**解説 2:プルを外す理由(確かめること 2)**

02 で見たとおり、RP2040 のピンは電源を入れた直後からプルダウンが有効で、`gpio_init` はそれを変えない。I2C の SDA・SCL は、Pico B の弱いプルアップだけで High になっている。そこに Pico A のプルダウン(同じくらいの強さ)がつながると、綱引きになって電圧が High と Low の中間あたりに落ち、`first=0` になったり、ふらついたりする。測る道具は、**測られる側に影響を与えない**ようにするのが原則。

**解説 3:割り込みを止める理由(確かめること 3)**

ためている途中で割り込み(UART の処理、タイマーなど)が入ると、その間は読めない。記録上は「1 回あたり 140 ns」として並べるので、割り込みが入ったところの時刻が実際とずれる。割り込みを止めておけば、ループは一定の速さで回り続ける。

止めている間は、USB の問い合わせにも答えられなくなる(04 の注意と同じ)。この 06 で `printf` を UART だけに出している(`CMakeLists.txt` で USB を使わない設定にしている)のは、このため。

**解説 4:`gpio_get_all()` の正体**

`gpio_get_all()` は、SIO の `GPIO_IN` レジスタを 1 回読むだけ(`sio_hw->gpio_in`)。SIO は CPU のすぐそばにあり、1 クロックで読める。全ピンが 1 つの 32 ビットのレジスタにまとまっているので、6 本を**同じ瞬間**に読める。1 本ずつ `gpio_get` すると、チャンネルごとに読む時刻がずれる。

</details>

## 課題 2:変化を待ってから取り込む(トリガー)

今の `capture()` は、SW1 を押した瞬間から取り込むので、送っている最中に当たらないと何も写らない。**トリガー**は「信号が変化するまで待ち、変化した瞬間から取り込む」仕組み。`wait_for_trigger()` を実装し、`capture()` に組み込む。

**できたら**:SW1 を押すと `waiting for trigger...` と出て、Pico B が次に送った瞬間に取り込まれる。毎回 `edges` が 0 でなくなる。

**確かめること**
1. 何もしていないとき(**アイドル**)の各線は High と Low のどちらかを、UART・I2C・SPI それぞれで確かめる(課題 1 の `first`)。
2. Pico B の USB を抜いて、2 秒たつと `no change within 2000 ms` と出ることを確かめる。
3. トリガーを待つ間も、割り込みを止めておく理由を考える。

<details>
<summary>答えに近いヒント</summary>

- 「アイドルの状態」は、待ち始める直前に `read_channels()` で読んだ値とする。`read_channels()` の値がそれと違ったら、変化したと判断する。
- 待つ時間の上限は、02 の課題 4 と同じく `time_us_32()` の差で測る。
- `capture()` の中で、割り込みを止めた**後**に `wait_for_trigger(read_channels())` を呼ぶ。`false` が返ったら、割り込みを戻してから 0 を返す。

</details>

<details>
<summary>答えと解説(できてから、または答え合わせに開く)</summary>

**答え**

```c
static bool wait_for_trigger(uint8_t idle) {
    uint32_t start = time_us_32();
    while (read_channels() == idle) {            // どれか 1 本でも変わるまで待つ
        if (time_us_32() - start >= TRIGGER_TIMEOUT_US) {
            return false;                        // 変化がないまま時間切れ
        }
    }
    return true;
}

static uint32_t capture(void) {
    uint32_t irq = save_and_disable_interrupts();

    if (!wait_for_trigger(read_channels())) {
        restore_interrupts(irq);                 // 割り込みは必ず戻してから抜ける
        return 0;
    }

    uint32_t start = time_us_32();
    for (int i = 0; i < NUM_SAMPLES; i++) {
        samples[i] = read_channels();
    }
    uint32_t elapsed_us = time_us_32() - start;

    restore_interrupts(irq);
    return elapsed_us;
}
```

**解説 1:アイドルの状態(確かめること 1)**

| 通信 | アイドルのとき | 最初の変化 |
|---|---|---|
| UART | TX は High | 開始ビットで Low に下がる |
| I2C | SDA・SCL とも High(プルアップ) | START で SDA が Low に下がる |
| SPI | CS は High、SCK は High(CPOL=1) | CS が Low に下がる |

どれも「High で待っていて、始まると Low に下がる」。そのため「どれか 1 本でも変わったら」という単純なトリガーで、どの通信の始まりもつかまえられる。市販のロジックアナライザでは、「CH0 の立ち下がり」のように、チャンネルと変化の向きを選べるのがふつう。

**解説 2:待つ間も割り込みを止める理由(確かめること 3)**

変化を見つけてから割り込みを止めると、止める処理の間に数クロック遅れるうえ、ちょうどそのとき割り込みが入ると、もっと遅れて最初の変化を取り逃がす。先に止めておけば、変化を見つけた次の周から、すぐに取り込みのループに入れる。それでも、変化してから最初の 1 回を読むまでに数十 ns の遅れはある。市販品は、トリガーの前の様子も残す(**プリトリガー**)ために、いつも読み続けて輪のように上書きし、トリガーが来たら止める、という作りになっている。

</details>

## 課題 3:VCD にして、PulseView で見る

`print_vcd()` を実装する。**VCD**(Value Change Dump)は、波形を「いつ・どの線が・何に変わったか」の文字の列で表す形式。PulseView で読み込める。

**できたら**:取り込むたびに、`---- VCD start ----` と `---- VCD end ----` の間に VCD が出る。それを保存して PulseView で開くと、波形が見え、UART の中身が `c` `o` `u` `n` `t` … と読み解かれる。

**VCD の書き方**

```
$timescale 1 ns $end                ← 時刻の単位(ここでは 1 ns)
$scope module pico $end
$var wire 1 A CH0 $end              ← 1 ビットの線「CH0」を、記号 A で表す
$var wire 1 B CH1 $end              ← CH1 は B で表す(以下 C、D、E、F)
...
$upscope $end
$enddefinitions $end
#0                                  ← 時刻 0 ns で
1A                                  ←   CH0 は 1
1B                                  ←   CH1 は 1
...
#2380                               ← 時刻 2380 ns で
0A                                  ←   CH0 が 0 に変わった
#9150000                            ← 最後の時刻(取り込みの終わり)
```

最初の時刻(`#0`)では全チャンネルの値を書き、そのあとは**変わった線だけ**を書く。記号は `'A' + ch`(CH0 が `A`、CH1 が `B` …)で作れる。

**PulseView で開く手順**

1. シリアルモニターで、`---- VCD start ----` の次の行から `---- VCD end ----` の前の行までをコピーする。
2. メモ帳に貼り、`capture.vcd` という名前で保存する(文字コードは UTF-8)。
3. PulseView の「Open」ボタンの横の ▼ から、「Import Value Change Dump data...」を選び、`capture.vcd` を開く。
4. 「Add protocol decoder」のボタンから、`UART` を選ぶ。左に出た UART の名前をクリックし、`RX` を `CH0`、`Baud rate` を `115200` にする。

**確かめること**
1. UART の波形の上に、送った文字が読み解かれて出ることを確かめる。開始ビット・データ・停止ビットの区切りを、05 の課題 1 の解説のタイミング図と見比べる。
2. Pico B を `PROTOCOL_I2C` にして取り込み、`I2C` のデコーダー(`SCL` を `CH2`、`SDA` を `CH1`)を付ける。受け手がいないので、住所 `0x17` の後に **NACK** が見えるはず。05 の課題 2 で送り手が `result=-1` になったのは、この瞬間。
3. Pico B を `PROTOCOL_SPI` にして取り込み、`SPI` のデコーダー(`CLK` を `CH3`、`MOSI` を `CH4`、`CS#` を `CH5`、`CPOL` と `CPHA` を 1)を付ける。送った数が読み解かれるかを見る。1 ビットあたり何回読めているかも、波形を拡大して数える。
4. UART を見ているときに、PulseView の時間の目盛りで 1 ビットの長さを測る。8.7 µs になっているか。

<details>
<summary>答えに近いヒント</summary>

- 先頭の部分(`$timescale` から `$enddefinitions` まで)は、`printf` で順に書くだけ。`$var` の行は、`for` で 6 本分を `printf("$var wire 1 %c CH%d $end\n", 'A' + ch, ch)` のように書ける。
- 前のサンプルとの違いは `samples[i] ^ samples[i - 1]`(XOR)で分かる。変わったビットだけが 1 になる。`i == 0` のときは、全ビットが変わったものとして扱う(`CHANNEL_MASK`)。
- `i` 番目のサンプルの時刻(ns)は `i × elapsed_us × 1000 ÷ NUM_SAMPLES`。掛け算が 32 ビットに入りきらないので、`(uint64_t)` にしてから計算し、`printf` は `%llu` で表示する。
- 最後に、取り込みの終わりの時刻(`elapsed_us × 1000`)を 1 行書いておくと、PulseView で最後まで表示される。

</details>

<details>
<summary>答えと解説(できてから、または答え合わせに開く)</summary>

**答え**

```c
static void print_vcd(uint32_t elapsed_us) {
    printf("---- VCD start ----\n");
    printf("$timescale 1 ns $end\n");
    printf("$scope module pico $end\n");
    for (int ch = 0; ch < NUM_CHANNELS; ch++) {
        printf("$var wire 1 %c CH%d $end\n", 'A' + ch, ch);
    }
    printf("$upscope $end\n");
    printf("$enddefinitions $end\n");

    for (int i = 0; i < NUM_SAMPLES; i++) {
        uint8_t changed = (i == 0) ? CHANNEL_MASK : (samples[i] ^ samples[i - 1]);
        if (changed == 0) {
            continue;                                  // 何も変わっていなければ書かない
        }
        uint64_t t_ns = (uint64_t)i * elapsed_us * 1000 / NUM_SAMPLES;
        printf("#%llu\n", (unsigned long long)t_ns);
        for (int ch = 0; ch < NUM_CHANNELS; ch++) {
            if ((changed >> ch) & 1) {
                printf("%d%c\n", (samples[i] >> ch) & 1, 'A' + ch);
            }
        }
    }
    uint64_t end_ns = (uint64_t)elapsed_us * 1000;
    printf("#%llu\n", (unsigned long long)end_ns);   // 取り込みの終わり
    printf("---- VCD end ----\n");
}
```

**解説 1:変わったところだけ書く理由**

65536 回分をすべて書くと、時刻の行も含めて 200 万文字近くになり、115200 bps の UART では 3 分近くかかる。実際の信号は、ほとんどの時間変化していないので、変わったところだけ書けば数百〜数千文字で済む。VCD がこの形をとっているのは、もともと回路のシミュレーションの結果を小さく保存するために作られた形式だから。

**解説 2:XOR で変化を見つける**

`a ^ b` は、`a` と `b` でビットが違うところだけが 1 になる。たとえば前が `0b111111`、今が `0b111110` なら、XOR は `0b000001` で、CH0 だけが変わったと分かる。1 回の計算で 6 本まとめて調べられる。

**解説 3:時刻の計算と、64 ビットにする理由**

`i` は最大 65535、`elapsed_us` は 9000 前後なので、`i × elapsed_us × 1000` は 5900 億ほどになり、32 ビット(約 43 億まで)に入りきらない。先に `(uint64_t)` にしておけば、掛け算が 64 ビットで行われる。また、先に割って `elapsed_us * 1000 / NUM_SAMPLES`(1 サンプルの ns)を整数にしてから掛けると、割り算の切り捨てが積み重なって、後ろのほうの時刻が大きくずれる。**掛け算を先、割り算を最後**にするのが、整数で比を計算するときの基本。

**解説 4:デコーダーが中身を読める理由(確かめること 1〜3)**

PulseView のデコーダーは、05 で学んだ決まり(UART の開始ビットと速さ、I2C の START と ACK、SPI の CS とクロックの形)を、波形に当てはめて読み解いているだけ。設定(速さ、CPOL・CPHA)を間違えると、読み解けなかったり、違う値になったりする。05 の解説 2(速さが合わないと)を、波形の上で確かめられる。

</details>

## 分かったら次へ

- 取り込める時間を長くする:変化したときだけ「時刻と値」を記録するようにすると、同じメモリで、変化の少ない信号をずっと長く記録できる。
- もっと速く、一定の間隔で読む:07 の PIO で「8 本を一定の間隔で読む」プログラムを作り、DMA(CPU を使わずにメモリへ運ぶ仕組み)でためると、100 MS/s 前後まで上げられる。公式サンプル [pico-examples の pio/logic_analyser](https://github.com/raspberrypi/pico-examples/tree/master/pio/logic_analyser) がその例。
- 次は [07 PIO 入門](../07-pio/README.md)。
