# 07-pio: PIO 入門

**PIO**(Programmable I/O)は、RP2040 に入っている「ピンを動かす専用の小さな CPU」。9 種類の命令だけを持ち、1 命令を 1 クロック(8 ns)で正確に実行する。CPU とは別に動くので、CPU が何をしていても、決めたとおりのタイミングでピンを動かしたり読んだりできる。

この課題では、PIO で LED を点滅させ、そのあと 05 で使った UART の送信と受信を、ハードウェアの UART を使わずに PIO で作る。作った UART の相手は Debug Probe なので、追加の配線はいらない。

組み込み特有の部分(PIO のプログラムと、それを動かす設定)は、[blink.pio](blink.pio)・[uart_tx.pio](uart_tx.pio)・[uart_rx.pio](uart_rx.pio) と [main.c](main.c) の `TODO` として空けてある。**自分で調べて実装する**。プログラムを PIO に書き込む部分や表示など、それ以外の部分は書いてある。

ヒントは課題ごとに 2 段階ある。まず「調べる場所」だけを見て、詰まったら折りたたみの「答えに近いヒント」を開く。

## PIO の作り(構成図)

PIO の中身を表した**構成図**。四角が部品、矢印がデータの流れを表す。

```mermaid
flowchart LR
    CPU["CPU<br/>(main.c)"] -- "pio_sm_put で入れる" --> TXF["TX FIFO<br/>(4 段)"]
    TXF -- "PULL / OUT" --> SM["ステートマシン<br/>(4 つあるうちの 1 つ)"]
    MEM["命令メモリ<br/>32 命令(4 つの SM で共有)"] -. "命令を読む" .-> SM
    SM -- "SET / OUT / side-set" --> PIN["ピン"]
    PIN -- "IN / WAIT" --> SM
    SM -- "PUSH / IN" --> RXF["RX FIFO<br/>(4 段)"]
    RXF -- "pio_sm_get で取り出す" --> CPU
```

- **ステートマシン**(SM)が、命令を実行する小さな CPU。1 つの PIO に 4 つあり、RP2040 には PIO が 2 つ(`pio0`・`pio1`)ある。
- **命令メモリ**は 1 つの PIO に 32 命令分だけ。.pio ファイルに書いたプログラムを、`pio_add_program()` でここに書き込む。
- **FIFO** は CPU とステートマシンの間の受け渡し口。CPU が TX FIFO に入れた値をステートマシンが取り出し(`PULL`)、ステートマシンが RX FIFO に入れた値を CPU が取り出す。
- 点線は、ステートマシンが命令メモリから命令を読むことを表す。

この図から、CPU がするのは「FIFO に入れる・取り出す」だけで、ピンを動かすタイミングはすべてステートマシンが受け持つことが分かる。

## 準備

1. 01 の配線(Debug Probe の D ポートと U ポート)をそのまま使う。05・06 の配線は外してよい(つないだままでも、GP0・GP1・GP25 以外は使わない)。
2. VS Code で **このフォルダ(`pico/07-pio`)を開く**。
3. この 07 では、GP0・GP1 を PIO の UART に使う。そのため、**`printf` のログは Pico の USB の COM ポート**に出る。**Debug Probe の COM ポートには、PIO が出した文字**が出る。2 つの COM ポートを両方開いておく(どちらも 115200 bps)。
4. `TODO` のままでもビルドと書き込みはできる。最初に一度書き込み、Pico の USB の COM ポートに `07-pio: mode=1` と `blink: sm=0 offset=...` が出ることを確かめておく(起動の 2 秒後に出る)。

## 調べる場所(全課題共通)

| 資料 | 場所 | 何が分かるか |
|---|---|---|
| RP2040 データシート | [RP2040 Datasheet](https://datasheets.raspberrypi.com/rp2040/rp2040-datasheet.pdf) の 3 章「PIO」 | 9 種類の命令(3.4 前後)、遅延(`[n]`)と side-set、FIFO、シフトの向き、クロックの分周 |
| SDK のヘッダー | `%USERPROFILE%\.pico-sdk\sdk\2.3.1\src\rp2_common\hardware_pio\include\hardware\pio.h` | ステートマシンの設定(`sm_config_set_...`)と操作(`pio_sm_...`)の関数 |
| SDK のドキュメント | [hardware_pio](https://www.raspberrypi.com/documentation/pico-sdk/hardware.html#group_hardware_pio) | 上と同じ内容を、Web で読みやすくしたもの |
| pioasm の書き方 | [Raspberry Pi Pico-series C/C++ SDK](https://datasheets.raspberrypi.com/pico/raspberry-pi-pico-c-sdk.pdf) の「Using PIOASM」の節 | .pio ファイルの書き方(`.program`、`.wrap`、`.side_set` など) |
| 公式のサンプル | [pico-examples の pio](https://github.com/raspberrypi/pico-examples/tree/master/pio) の `pio_blink`、`uart_tx`、`uart_rx` | 動く完全な例。この課題の答えは、これらをもとにしている |
| 作られたヘッダー | ビルド後の `build/blink.pio.h` など | .pio ファイルがどんな機械語(16 ビットの数)になったか |

PIO の命令は 9 種類しかないので、データシートの命令の表を一通り眺めてから始めるとよい。

## 課題 1:PIO で LED を点滅させる

`MODE` は `MODE_BLINK` のまま。[blink.pio](blink.pio) にプログラムを書き、[main.c](main.c) の `blink_init()` を実装する。

**できたら**:LED が約 1 秒ごとに点滅する(0.5 秒点いて 0.5 秒消える)。CPU はその間、2 秒ごとに `CPU is idle` を表示しているだけ。

**確かめること**
1. 自分のプログラムの 1 周が何命令ぶん(何クロック)かを数え、PIO のクロック(約 1907 Hz)から点滅の周期を計算する。
2. デバッガで、`while` の中の `sleep_ms` の行にブレークポイントを置いて止める。CPU が止まっている間も LED が点滅し続けることを確かめる。01 の課題 6(止めると LED も止まった)と比べる。
3. 止めたまま、XPERIPHERALS の `PIO0` を開く。`SM0_ADDR`(今実行している命令の番地)を何回か見直して、変わっていくことを確かめる。`SM0_CLKDIV` の `INT` も見る。
4. `build/blink.pio.h` を開き、自分の書いた命令が、どんな 16 ビットの数になったかを見る。

<details>
<summary>答えに近いヒント</summary>

- ピンを 1 や 0 にするのは `set pins, 1` / `set pins, 0`。
- 1 命令は約 0.52 ms なので、0.5 秒待つには 1000 命令ぶん近く待つ必要がある。命令メモリは 32 命令しかないので、**繰り返し**で待つ。
- 繰り返しには、数を数えるレジスタ `x` を使う。`set x, 31` で 31 を入れ、`jmp x-- 番地` で「x が 0 でなければ 1 減らして、番地へ飛ぶ」。これで 32 回繰り返す。
- 命令の後ろに `[29]` を付けると、その命令のあと 29 クロック余分に待つ(遅延)。
- C 側の設定は、`pio_gpio_init`、`pio_sm_set_consecutive_pindirs`、`blink_program_get_default_config`(作られたヘッダーにある)、`sm_config_set_set_pins`、`sm_config_set_clkdiv`、`pio_sm_init`、`pio_sm_set_enabled` の順。

</details>

<details>
<summary>答えと解説(できてから、または答え合わせに開く)</summary>

**答え**

[blink.pio](blink.pio):

```
.program blink
.wrap_target
    set pins, 1             ; LED を点ける
    set x, 31               ; x = 31(32 回数える)
on_wait:
    jmp x-- on_wait [29]    ; 1 周 30 クロック × 32 回 = 960 クロック待つ
    set pins, 0             ; LED を消す
    set x, 31
off_wait:
    jmp x-- off_wait [29]
.wrap
```

[main.c](main.c):

```c
static void blink_init(PIO pio, uint sm, uint offset, uint pin) {
    pio_gpio_init(pio, pin);                                // ピンを PIO につなぐ(FUNCSEL を PIO0 に)
    pio_sm_set_consecutive_pindirs(pio, sm, pin, 1, true);  // そのピンを出力にする
    pio_sm_config c = blink_program_get_default_config(offset);
    sm_config_set_set_pins(&c, pin, 1);                     // SET 命令で動かすピン = pin から 1 本
    sm_config_set_clkdiv(&c, 65535.0f);                     // 125 MHz ÷ 65535 ≒ 1907 Hz
    pio_sm_init(pio, sm, offset, &c);                       // 設定を反映し、先頭の番地から始める準備
    pio_sm_set_enabled(pio, sm, true);                      // 動かし始める
}
```

**解説 1:周期の計算(確かめること 1)**

| 部分 | クロック |
|---|---|
| `set pins, 1` | 1 |
| `set x, 31` | 1 |
| `jmp x-- on_wait [29]` × 32 回 | 30 × 32 = 960 |
| 点いている時間の合計 | 962 |

消えている時間も同じく 962 クロック。PIO のクロックは 125 MHz ÷ 65535 ≒ 1907 Hz なので、962 ÷ 1907 ≒ 0.50 秒ずつ点いて消える。`[29]` の上限は 31(side-set を使うと減る)、`x` に `set` で入れられるのは 0〜31。この 2 つの組み合わせで、32 命令の中で長い時間を作っている。

`.wrap_target` と `.wrap` は、「`.wrap` まで来たら `.wrap_target` に戻る」という印。最後に `jmp` を書かなくても、0 クロックで先頭に戻れる。

**解説 2:CPU を止めても点滅が続く(確かめること 2・3)**

01 では、点滅の時間を `sleep_ms` で作っていた。`sleep_ms` が使うタイマーは、デバッガで CPU を止めると一緒に止まるように作られている(デバッグしやすくするため)。だから CPU を止めると LED も止まった。

PIO のステートマシンは CPU とは別に、自分のクロックで命令を実行し続ける。CPU を止めても、`SM0_ADDR` は進み続け、LED も点滅し続ける。これが「CPU が何をしていても、決めたタイミングでピンを動かせる」ということ。

**解説 3:`pio_gpio_init` の役割**

02 で、`gpio_init` がピンを SIO(CPU が直接読み書きする係)につなぐことを見た。`pio_gpio_init` は、同じピンを PIO0 につなぐ(`FUNCSEL` を 6 にする)。ピンはどれか 1 つの係にしかつながらないので、PIO で動かすピンは `gpio_init` ではなく `pio_gpio_init` を使う。`main()` の `MODE_BLINK` で LED に `gpio_init` をしていないのは、このため。

**解説 4:命令が数になる(確かめること 4)**

`build/blink.pio.h` には、`0xe001`(`set pins, 1`)のような 16 ビットの数が並ぶ。上の 3 ビットが命令の種類(SET は `111`)、次の 5 ビットが遅延と side-set、残りが命令ごとの引数。`pio_add_program()` は、この数の並びを PIO の命令メモリ(`INSTR_MEM0`〜`INSTR_MEM31`)に書き込んでいる。

</details>

## 課題 2:PIO で UART の送信を作る

`MODE` を `MODE_UART_TX` に変える。[uart_tx.pio](uart_tx.pio) にプログラムを書き、`uart_tx_init()` と `uart_tx_putc()` を実装する。

05 の課題 1 の解説のタイミング図(開始ビット・データ 8 ビット・停止ビット)を、PIO の命令で作る。PIO のクロックを「1 ビットの長さの 8 分の 1」にしておき、**8 クロックで 1 ビット**を出す。

**できたら**:**Debug Probe の COM ポート**に、1 秒ごとに `hello from PIO 0`、`1`、… と出る。ハードウェアの UART を使わずに、PIO だけで UART を作れたことになる。

**確かめること**
1. 自分のプログラムで、開始ビット・各データビット・停止ビットが、それぞれちょうど 8 クロックになっているかを数える。
2. `uart_tx_init()` で、ピンを出力にする前に High にしておくのはなぜかを考える。順番を逆にして、起動直後の最初の文字が崩れることがあるかを試す。
3. `sm_config_set_out_shift()` の「右シフト」を「左シフト」にすると、何が出るかを考える(試してもよい)。
4. `uart_tx_puts()` は 18 文字ほどを一度に入れようとする。FIFO の段数と比べて、`uart_tx_putc()` の中で何が起きているかを考える。

<details>
<summary>答えに近いヒント</summary>

- 使う命令:`pull`(TX FIFO から 1 つ取り出して OSR というレジスタに入れる。空なら待つ)、`set x, 7`、`out pins, 1`(OSR から 1 ビット出す)、`jmp x--`。
- **side-set** を使うと、命令を実行するのと同時に、ピンを High / Low にできる。`.side_set 1 opt` と宣言し、`pull side 1 [7]`(待っている間も High)、`set x, 7 side 0 [7]`(開始ビットの Low を出しつつ x を準備)のように書く。
- 1 ビット = `out pins, 1`(1 クロック)+ `jmp x-- bitloop [6]`(7 クロック)= 8 クロック。
- C 側:`pio_sm_set_pins_with_mask` で High にしてから `pio_sm_set_pindirs_with_mask` で出力に。`sm_config_set_out_pins`、`sm_config_set_sideset_pins`、`sm_config_set_out_shift(&c, true, false, 32)`、`sm_config_set_fifo_join(&c, PIO_FIFO_JOIN_TX)`、分周は `clock_get_hz(clk_sys) / (8 * baud)`。
- `uart_tx_putc()` は `pio_sm_put_blocking()` を使う。
- pico-examples の `pio/uart_tx` がほぼ同じ形。

</details>

<details>
<summary>答えと解説(できてから、または答え合わせに開く)</summary>

**答え**

[uart_tx.pio](uart_tx.pio):

```
.program uart_tx
.side_set 1 opt
    pull       side 1 [7]   ; 1 文字取り出す。待っている間もピンは High(停止ビット・アイドル)
    set x, 7   side 0 [7]   ; ピンを Low(開始ビット)にして 8 クロック保つ。x = 7
bitloop:
    out pins, 1             ; 下の桁から 1 ビット出す
    jmp x-- bitloop   [6]   ; 1 + 7 = 8 クロックで 1 ビット。8 回繰り返す
```

[main.c](main.c):

```c
static void uart_tx_init(PIO pio, uint sm, uint offset, uint pin, uint baud) {
    pio_sm_set_pins_with_mask(pio, sm, 1u << pin, 1u << pin);     // 先に High にしておく
    pio_sm_set_pindirs_with_mask(pio, sm, 1u << pin, 1u << pin);  // それから出力にする
    pio_gpio_init(pio, pin);

    pio_sm_config c = uart_tx_program_get_default_config(offset);
    sm_config_set_out_shift(&c, true, false, 32);   // 右シフト(下の桁から)、自動 pull なし
    sm_config_set_out_pins(&c, pin, 1);             // OUT で動かすピン
    sm_config_set_sideset_pins(&c, pin);            // side-set で動かすピン(同じピン)
    sm_config_set_fifo_join(&c, PIO_FIFO_JOIN_TX);  // RX FIFO は使わないので、TX FIFO を 8 段にする
    sm_config_set_clkdiv(&c, (float)clock_get_hz(clk_sys) / (8 * baud));  // 8 クロックで 1 ビット
    pio_sm_init(pio, sm, offset, &c);
    pio_sm_set_enabled(pio, sm, true);
}

static void uart_tx_putc(PIO pio, uint sm, char c) {
    pio_sm_put_blocking(pio, sm, (uint32_t)(uint8_t)c);  // TX FIFO に入れる。いっぱいなら空くまで待つ
}
```

**解説 1:命令とタイミング図(確かめること 1)**

`a`(0x61 = 2 進数で 0110 0001)を送るときの、命令とピンの関係を**タイミング図**で表す。上の線(`‾`)が High、下の線(`_`)が Low。1 マスが 1 ビット = 8 クロック(115200 bps なら約 8.7 µs)。下の行は、その間に実行している命令。

```
ピン  ‾‾‾‾‾‾|____|‾‾‾‾|_________________________|‾‾‾‾|____|‾‾‾‾‾‾‾‾‾
ビット アイドル 開始   1    0    0    0    0    1    1    0   停止
命令   pull   set   out+jmp を 8 回(x = 7, 6, … 0)        pull(次の文字を待つ)
```

- 開始ビット:`set x, 7 side 0 [7]` の 1 + 7 = 8 クロック。
- データ:`out pins, 1`(1)+ `jmp x-- bitloop [6]`(1 + 6)= 8 クロック × 8 回。`x` が 0 のときの `jmp` は飛ばずに次へ進む。
- 停止ビット:先頭に戻った `pull side 1 [7]` の 8 クロック。次の文字がなければ、`pull` で待っている間もずっと High(アイドル)。

`[7]` が付いていても、`pull` で待つ時間は遅延に数えない。遅延は、待ちが終わってから数え始める。

**解説 2:side-set を使う理由**

1 命令で「ピンを動かす」と「別の仕事(FIFO から取り出す、x を準備する)」を同時にできる。side-set を使わないと、開始ビットを出す命令と `set x, 7` が別の命令になり、そのぶんの時間も計算に入れる必要がある。32 命令しかない PIO では、命令の数を減らせるのも大事。`opt` は「side-set を書かない命令もある」という意味で、`out` や `jmp` はピンを side-set で動かさない。代わりに遅延に使えるビットが減り、`[7]` までになる。

**解説 3:先に High にする理由(確かめること 2)**

UART の受け手(Debug Probe)は、High→Low を開始ビットと見なす。出力にした瞬間にピンが Low だと、それを開始ビットと勘違いして、意味のない文字を 1 つ受け取ってしまう。先に High を設定してから出力にすれば、線はずっと High(アイドル)のままで始まる。

**解説 4:シフトの向き(確かめること 3)**

UART は下の桁から送る決まり。右シフトにすると、`out pins, 1` は OSR の bit 0 から順に出す。左シフトにすると bit 31 から出すので、32 ビットのうち上の 8 ビット(ここでは 0)が出て、文字は届かない。

**解説 5:FIFO が詰まったとき(確かめること 4)**

TX FIFO は 4 段で、`PIO_FIFO_JOIN_TX` で RX の分を借りると 8 段になる。18 文字を入れようとすると、ステートマシンが取り出した分(OSR に 1 文字)と FIFO の 8 文字で、10 文字目あたりから入らなくなる。`pio_sm_put_blocking()` は、ステートマシンが 1 文字取り出して空きができるまで待つ。1 文字に約 87 µs かかるので、`uart_tx_puts()` は全体で 1 ms 近く待つ。CPU に待たせたくないときは、DMA や割り込みで FIFO に補充する。

</details>

## 課題 3:PIO で UART の受信を作り、エコーする

`MODE` を `MODE_ECHO` に変える。[uart_rx.pio](uart_rx.pio) にプログラムを書き、`uart_rx_init()` と `uart_rx_getc()` を実装する。送信は課題 2 のものを使う。

**できたら**:Debug Probe の COM ポートを開いたシリアルモニターで文字を打って送ると、その文字がそのまま返ってくる(エコー)。Pico の USB の COM ポートには `rx: 0x61 'a'` のように出る。

**確かめること**
1. 開始ビットを見つけてから、最初のデータビットを読むまで、何クロック待つのがよいかを考える(ビットの「真ん中」で読みたい)。
2. `uart_rx_getc()` で、受け取った 32 ビットのどこに 8 ビットが入っているかを、`printf("%08lx", ...)` などで確かめる。
3. このプログラムは停止ビットを確かめていない。停止ビットが High でなかったら(速さが合っていないなど)、どうなるかを考える。

<details>
<summary>答えに近いヒント</summary>

- 使う命令:`wait 0 pin 0`(IN で割り当てたピンの 0 番目が Low になるまで待つ)、`set x, 7 [n]`、`in pins, 1`(1 ビット読んで ISR というレジスタに入れる)、`jmp x--`。
- 開始ビットの立ち下がりから、最初のデータビットの真ん中までは 1.5 ビット = 12 クロック。`wait` が終わってから `in` を実行するまでに 12 クロックになるように、`set x, 7` の遅延を決める。
- 自動 push:`sm_config_set_in_shift(&c, true, true, 8)`(右シフト、自動 push する、8 ビットで)。8 ビットたまると、自動で RX FIFO に入る。
- 右シフトで入れると、ビットは 32 ビットの**上の端**から入ってくる。8 ビットぶん入った時点で、bit 31〜24 にある。
- C 側:`pio_sm_set_consecutive_pindirs(..., false)`(入力)、`pio_gpio_init`、`gpio_pull_up`、`sm_config_set_in_pins`、`sm_config_set_fifo_join(&c, PIO_FIFO_JOIN_RX)`。取り出すのは `pio_sm_get_blocking()`。
- pico-examples の `pio/uart_rx` の、最小の版(`uart_rx_mini`)がほぼ同じ形。

</details>

<details>
<summary>答えと解説(できてから、または答え合わせに開く)</summary>

**答え**

[uart_rx.pio](uart_rx.pio):

```
.program uart_rx
.wrap_target
    wait 0 pin 0            ; 開始ビット(Low)を待つ
    set x, 7        [10]    ; 1.5 ビットぶん待って、最初のデータビットの真ん中へ。x = 7
bitloop:
    in pins, 1              ; 1 ビット読む
    jmp x-- bitloop [6]     ; 8 クロックで 1 ビット。8 回繰り返す(8 ビットたまると自動で RX FIFO へ)
.wrap
```

[main.c](main.c):

```c
static void uart_rx_init(PIO pio, uint sm, uint offset, uint pin, uint baud) {
    pio_sm_set_consecutive_pindirs(pio, sm, pin, 1, false);  // 入力にする
    pio_gpio_init(pio, pin);
    gpio_pull_up(pin);                                       // 線が外れていても High(アイドル)にしておく

    pio_sm_config c = uart_rx_program_get_default_config(offset);
    sm_config_set_in_pins(&c, pin);                 // IN と WAIT で読むピン
    sm_config_set_in_shift(&c, true, true, 8);      // 右シフト、自動 push、8 ビットで
    sm_config_set_fifo_join(&c, PIO_FIFO_JOIN_RX);  // TX FIFO は使わないので、RX FIFO を 8 段にする
    sm_config_set_clkdiv(&c, (float)clock_get_hz(clk_sys) / (8 * baud));
    pio_sm_init(pio, sm, offset, &c);
    pio_sm_set_enabled(pio, sm, true);
}

static char uart_rx_getc(PIO pio, uint sm) {
    return (char)(pio_sm_get_blocking(pio, sm) >> 24);  // 8 ビットは bit 31〜24 に入っている
}
```

この解説には図が 2 つある。先に解説 1 のタイミング図(いつ読むか)、次に解説 2 の ISR の図(読んだビットがどこにたまるか)の順に読む。

**解説 1:真ん中で読む(確かめること 1)**

`wait 0 pin 0` が開始ビットの立ち下がりを見つけた瞬間を 0 とすると、各ビットの真ん中は次の時刻になる(1 ビット = 8 クロック)。次の**タイミング図**で、上の行はピン(`‾` が High、`_` が Low)、中の行は時刻(クロック)、`↑` は `in` で読む時刻。

```
ピン   ‾‾‾‾|_______|  bit0  |  bit1  |  bit2  | …
時刻       0       8   12   16   20   24   28
               開始ビット  ↑ 真ん中   ↑ 真ん中   ↑ 真ん中
```

`set x, 7 [10]` で 1 + 10 = 11 クロック。その次の 12 クロック目に `in pins, 1` で bit 0 を読む。そこから 8 クロックごとに bit 1、bit 2 … を読む。端で読むと、線の変わり目にかかって読み違えやすい。真ん中で読めば、送り手と受け手の速さが少しずれていても、正しく読める。ハードウェアの UART も、1 ビットを細かく区切って、真ん中あたりで読んでいる。

**解説 2:上の端に入る理由(確かめること 2)**

右シフトでは、`in pins, 1` のたびに ISR が右に 1 つずれ、新しいビットは bit 31 に入る。最初に読んだ bit 0 は、8 回ずれて bit 24 にたどり着く。次は、ISR(32 ビット)の中身を表した図。`[ ]` の左端が bit 31、`|` の左側が上の 8 ビット。

```
1 回目の in 後: [b0 . . . . . . . | ... ]   ← bit 31 に b0
8 回目の in 後: [b7 b6 b5 b4 b3 b2 b1 b0 | 0 ... 0 ]  ← bit 31〜24 に 1 文字
```

自動 push は ISR をそのまま RX FIFO に入れるので、CPU 側で 24 ビット右にずらして取り出す。`printf("%08lx")` で見ると、`a` は `61000000` になっている。

**解説 3:停止ビットを確かめないと(確かめること 3)**

最後の `jmp` が終わったとき、時刻はちょうど停止ビットの始まりあたり。そのまま先頭の `wait 0 pin 0` に戻る。停止ビットが正しく High なら、次の開始ビットを待つ。速さが合っていないなどで停止ビットの位置が Low だと、それを次の開始ビットと勘違いして、ずれたまま読み続ける。ハードウェアの UART は、これを**フレーミングエラー**として知らせる。pico-examples の `uart_rx`(最小でない版)は、停止ビットを `jmp pin` で確かめ、Low ならエラーとして読み捨てる作りになっている。

</details>

## 分かったら次へ

- 06 のロジックアナライザで、課題 2 の PIO の UART の波形を見る。ハードウェアの UART(05)と同じ形になっているかを比べる。
- 課題 1 の点滅を、CPU から速さを変えられるようにする(TX FIFO から待ち時間の値を受け取る。pico-examples の `pio/pio_blink` がその例)。
- 06 のロジックアナライザを PIO と DMA で作り直す(06 の「分かったら次へ」)。
- WS2812(フルカラー LED)が手に入ったら、PIO で光らせる。1 ビットを High の長さで表す、決まったタイミングの信号で、PIO がもっとも得意とする使い方の 1 つ(pico-examples の `pio/ws2812`)。
