# 04-usb-keyboard: USB HID マクロキーボード

Pico を USB の**キーボード**にして、2 つのタクトスイッチにショートカット(Ctrl+C と Ctrl+V)を割り当てる。USB の通信は、SDK に入っている **TinyUSB** というライブラリが受け持つ。自分で書くのは、PC への自己紹介の表(**ディスクリプタ**)と、「今どのキーが押されているか」を伝えるデータ(**レポート**)。

組み込み特有の部分(ディスクリプタ、レポートの組み立て、PC から来たデータの受け取り)は、[main.c](main.c) と [usb_descriptors.c](usb_descriptors.c) の `TODO` として空けてある。**自分で調べて実装する**。TinyUSB の起動やボタンの読み取りなど、それ以外の部分は書いてある。

ヒントは課題ごとに 2 段階ある。まず「調べる場所」だけを見て、詰まったら折りたたみの「答えに近いヒント」を開く。

## 全体の流れ(つながり方の図)

Pico と PC のあいだで、何がどの順でやりとりされるかを表した**シーケンス図**。縦の線が登場するもの(左が PC、右が Pico)、上から下へ時間が進む。実線の矢印は送る側から受ける側への問い合わせやデータ、点線の矢印はその返事を表す。課題 1 で前半(列挙)を、課題 2〜4 で後半を作る。

```mermaid
sequenceDiagram
    participant PC
    participant Pico
    Note over PC,Pico: 列挙(USB に挿した直後に 1 回)。課題 1
    PC->>Pico: デバイスディスクリプタをください
    Pico-->>PC: VID・PID など(機器全体の自己紹介)
    PC->>Pico: コンフィギュレーションディスクリプタをください
    Pico-->>PC: 「キーボードの機能が 1 つあります」
    PC->>Pico: レポートディスクリプタをください
    Pico-->>PC: 「8 バイトで、キーの状態を送ります」
    Note over PC,Pico: ふだんの動き。課題 2〜4
    PC->>Pico: 10 ms ごとに「変化はある?」
    Pico-->>PC: キーボードのレポート(押されているキー)
    PC->>Pico: Caps Lock の状態(課題 4)
```

この図から、Pico が自分から勝手に送るのではなく、**PC からの問い合わせに答える**形で通信が進むことが分かる。`main()` のループで `tud_task()` を休まず呼んでいるのは、この問い合わせに遅れずに答えるため。

## 準備

1. 01 の配線(Debug Probe の D ポートと U ポート)と、02 のタクトスイッチ(SW1 は GP14、SW2 は GP15)をそのまま使う。
2. Pico の USB を PC につなぐ。この USB がキーボードになる。
3. VS Code で **このフォルダ(`pico/04-usb-keyboard`)を開く**。
4. 書き込みは **Debug Probe で行う**(`Flash Pico Project (SWD)` か `F5`)。USB をキーボードに使うので、`Run Pico Project (USB)` では書き込めない。
5. `printf` の出力は、Debug Probe の COM ポートにだけ出る(Pico の USB からは出ない)。
6. `TODO` のままでもビルドと書き込みはできる。最初に一度書き込み、シリアルに `04-usb-keyboard: start` が出ることを確かめておく。

**注意**
- 課題 2 以降は、Pico が本物のキーボードとしてキーを送る。試すときは**メモ帳を開いて、そこにカーソルを置いてから**ボタンを押す。
- デバッガで止めると、Pico は PC の問い合わせに答えられなくなり、しばらくすると PC から外された扱いになる。続行すると、また認識し直される(シリアルに `USB unmounted` / `USB mounted` が出る)。

## 調べる場所(全課題共通)

| 資料 | 場所 | 何が分かるか |
|---|---|---|
| TinyUSB の HID の関数 | `%USERPROFILE%\.pico-sdk\sdk\2.3.1\lib\tinyusb\src\class\hid\hid_device.h` | レポートを送る関数、レポートディスクリプタを作るマクロ、呼ばれる関数(コールバック) |
| TinyUSB の HID の定数 | 同じフォルダの `hid.h` | キーの番号(`HID_KEY_...`)、修飾キー(`KEYBOARD_MODIFIER_...`)、LED(`KEYBOARD_LED_...`) |
| TinyUSB のディスクリプタのマクロ | `...\lib\tinyusb\src\device\usbd.h` | `TUD_CONFIG_DESCRIPTOR`、`TUD_HID_DESCRIPTOR` など |
| TinyUSB の公式サンプル | `...\lib\tinyusb\examples\device\hid_composite\src\`、`hid_boot_interface\src\` | キーボード・マウスなどを作る完全な例。このフォルダのファイルは、ここから必要な分だけを取り出したもの |
| USB の HID の規格 | [USB-IF: HID Usage Tables](https://usb.org/document-library/hid-usage-tables-15) の「Keyboard/Keypad Page」 | キーの番号の一覧(`hid.h` の値はここから来ている) |
| VS Code | 関数名やマクロ名の上で `F12`(定義へ移動) | TinyUSB の中身を直接読める |

PC 側の見え方は、Windows の **デバイス マネージャー**(スタートボタンを右クリック)で確かめる。「キーボード」の下に `HID キーボード デバイス` が増えれば、キーボードとして認識されている。製品名は「設定」→「Bluetooth とデバイス」→「デバイス」に出る。

## 課題 1:ディスクリプタを書いて、キーボードとして認識させる

[usb_descriptors.c](usb_descriptors.c) の `TODO(課題 1)` を埋める。デバイスディスクリプタと文字列ディスクリプタは書いてあるので、まず上から読んで、何が書いてあるかをつかむ。

**できたら**:Pico を書き込むと、デバイス マネージャーの「キーボード」に `HID キーボード デバイス` が増える。シリアルに `USB mounted` が出る。

**確かめること**
1. `TODO` のままで書き込み、デバイス マネージャーでどう見えるかを先に見ておく(キーボードとしては出てこない)。
2. レポートディスクリプタを埋め、`sizeof(desc_hid_report)` が何バイトになるかを、デバッガ(WATCH)か `printf` で確かめる。
3. コンフィギュレーションディスクリプタの「全体の長さ」を、わざと 1 減らして書き込んでみる。PC がどう扱うかを見たら、元に戻す。
4. 製品名を自分で決めた名前に変え、「設定」の「デバイス」に出る名前が変わることを確かめる。

<details>
<summary>答えに近いヒント</summary>

- レポートディスクリプタは、`hid_device.h` の `TUD_HID_REPORT_DESC_KEYBOARD()` で作れる(引数なしでよい)。
- インターフェースは `usbd.h` の `TUD_HID_DESCRIPTOR(...)` で 1 行。プロトコルは `HID_ITF_PROTOCOL_KEYBOARD`、レポートディスクリプタの長さは `sizeof(desc_hid_report)`、エンドポイントは `EPNUM_HID`、最大の長さは `CFG_TUD_HID_EP_BUFSIZE`、間隔は `10` くらい。
- 全体の長さは、`TUD_CONFIG_DESC_LEN` に、HID のインターフェースの長さ `TUD_HID_DESC_LEN` を足す。
- インターフェースの数は、`enum` の `ITF_NUM_TOTAL`(= 1)。
- 公式サンプル `hid_composite` の `usb_descriptors.c` が、ほぼ同じ形。

</details>

<details>
<summary>答えと解説(できてから、または答え合わせに開く)</summary>

**答え**

```c
static uint8_t const desc_hid_report[] = {
    TUD_HID_REPORT_DESC_KEYBOARD(),
};

#define CONFIG_TOTAL_LEN (TUD_CONFIG_DESC_LEN + TUD_HID_DESC_LEN)

static uint8_t const desc_configuration[] = {
    TUD_CONFIG_DESCRIPTOR(1, ITF_NUM_TOTAL, 0, CONFIG_TOTAL_LEN, 0, 100),
    TUD_HID_DESCRIPTOR(ITF_NUM_HID, 0, HID_ITF_PROTOCOL_KEYBOARD, sizeof(desc_hid_report),
                       EPNUM_HID, CFG_TUD_HID_EP_BUFSIZE, 10),
};
```

**解説 1:3 種類のディスクリプタの役割**

構成図(入れ子の関係)で表すと次のようになる。四角が 1 つのディスクリプタ、矢印は「この中にこれがある」という入れ子の関係を表す。点線は、別の問い合わせで送る表であることを表す。

```mermaid
flowchart TD
    D["デバイスディスクリプタ<br/>VID・PID・文字列の番号"] --> C["コンフィギュレーションディスクリプタ<br/>全体の長さ・インターフェースの数・電流"]
    C --> I["インターフェース(HID・キーボード)"]
    I --> H["HID ディスクリプタ<br/>レポートディスクリプタの長さ"]
    I --> E["エンドポイント 0x81(IN)<br/>10 ms ごと・最大 8 バイト"]
    H -.-> R["レポートディスクリプタ<br/>8 バイトのレポートの形"]
```

| 表 | PC が知ること |
|---|---|
| デバイス | 誰が作った何という機器か(VID・PID)。ドライバーを選ぶ手がかり |
| コンフィギュレーション | 機器の中にどんな機能(インターフェース)があり、どの通り道(エンドポイント)を使うか。電流はいくら使うか |
| レポート(HID) | キーボードが送るデータの並び。何バイト目が何を表すか |

`TUD_HID_DESCRIPTOR` は、インターフェース・HID・エンドポイントの 3 つの表(9 + 9 + 7 = 25 バイト)をまとめて書くマクロ。`TUD_HID_DESC_LEN` はその長さ。

**解説 2:レポートの形(確かめること 2)**

`TUD_HID_REPORT_DESC_KEYBOARD()` は 60 数バイトの表になる(`sizeof` で確かめた値)。表の中身は「1 バイト目は修飾キー(Ctrl・Shift など)の 8 個のオンオフ、2 バイト目は予備、3〜8 バイト目は押されているキーの番号を 6 個まで」という説明。PC はこの説明を読んで、届いた 8 バイトを解釈する。

次は、8 バイトのレポートの**並びを表した図**。左から 0 バイト目、1 バイト目 … と並び、`[ ]` の 1 つが 1 バイト。

```
バイト:  0          1      2     3     4     5     6     7
       [修飾キー] [予備] [キー1][キー2][キー3][キー4][キー5][キー6]
```

プロトコルに `HID_ITF_PROTOCOL_KEYBOARD`(ブートキーボード)を指定すると、PC の BIOS 画面のような、レポートディスクリプタを読まない場面でも使える。そのときは、決まった 8 バイトの形で送ることが前提になる。上の形は、その決まった形と同じ。

**解説 3:長さを間違えると(確かめること 3)**

PC は、まずコンフィギュレーションディスクリプタの先頭の 9 バイトだけを読んで「全体の長さ」を知り、その長さ分をもう一度読む。長さが実際と合わないと、表を正しく区切れず、PC は機器を正しく認識できない(デバイス マネージャーにエラーの印が付く、などの形で出る)。マクロで長さを足し算しているのは、この数え間違いを防ぐため。

**解説 4:VID と PID**

PC は VID と PID の組で機器を見分ける。同じ組で中身(ディスクリプタ)を変えると、Windows が前に覚えた情報と食い違い、うまく認識されないことがある。そのときは PID を 1 つ変えるか、デバイス マネージャーで古い機器を削除してから挿し直す。`0xCAFE` は TinyUSB が試作用に使っている値で、製品として配る機器には使えない。

</details>

## 課題 2:SW1 で「a」を打つ

[main.c](main.c) の `send_keyboard_report()` を実装する。SW1 を押している間は「a が押されている」、離したら「何も押されていない」というレポートを送る。

**できたら**:メモ帳で SW1 を押すと `a` が 1 文字入る。押し続けると、ふつうのキーボードと同じように `aaaa…` と続く。

**確かめること**
1. `HID_KEY_A` の値を `hid.h` で調べる。文字の `'a'`(ASCII で 0x61)と同じ値か。
2. 離したときのレポート(何も押されていない)を、わざと送らないようにして試す。何が起きるかを見たら、元に戻す。
3. 押し続けると `a` が続くのは、Pico が何回も送っているからか、PC がしているのかを考える(シリアルの `SW1=1 SW2=0` は何回出るか)。

<details>
<summary>答えに近いヒント</summary>

- 送る関数は `tud_hid_keyboard_report(レポート ID, 修飾キー, キーの配列)`。レポート ID は、レポートディスクリプタで ID を付けていないので `0`。キーの配列は `uint8_t keycode[6]`。
- 送る前に `tud_hid_ready()` で、送れる状態か(前のレポートを PC が受け取り終えたか)を確かめる。送れないときは `false` を返すと、`hid_task()` が次の周回でもう一度呼ぶ。
- 押されていないときは、キーの配列をすべて 0 にして送る。
- `uint8_t keycode[6] = {0};` と書くと、6 個すべてが 0 で始まる。

</details>

<details>
<summary>答えと解説(できてから、または答え合わせに開く)</summary>

**答え**

```c
static bool send_keyboard_report(bool sw1, bool sw2) {
    (void)sw2;
    if (!tud_hid_ready()) {
        return false;                    // まだ送れない。次の周回でもう一度
    }
    uint8_t keycode[6] = {0};            // 何も押されていない状態から始める
    if (sw1) {
        keycode[0] = HID_KEY_A;
    }
    return tud_hid_keyboard_report(0, 0, keycode);
}
```

**解説 1:キーの番号は文字ではない(確かめること 1)**

`HID_KEY_A` は `0x04` で、ASCII の `'a'`(0x61)とは違う。HID のキーの番号は「キーボードのどの**位置**のキーか」を表し、それがどの文字になるかは PC 側の設定(キーボードの配列)で決まる。たとえば `HID_KEY_A` に Shift を付けて送ると `A`、日本語入力がオンならローマ字入力の「あ」になる。記号のキーは、英語配列と日本語配列で出る文字が変わることがある。

**解説 2:レポートは「出来事」ではなく「今の状態」(確かめること 2・3)**

キーボードのレポートは、「a を押した」という出来事ではなく、「今 a が押されている」という**状態**を伝える。PC は、前に届いた状態と比べて、押された・離されたを判断する。

- 離したときのレポートを送らないと、PC にとっては「a がずっと押されたまま」なので、`aaaa…` が止まらなくなる。次に何かのレポートが届くまで続く。
- 押し続けたときの連続入力(**キーリピート**)は、PC がしている。Pico がレポートを送るのは状態が変わったときだけで、シリアルの `SW1=1` も押したときに 1 回しか出ない。キーリピートの速さは、Windows の「キーボードのプロパティ」で変わる。

**解説 3:`tud_hid_ready()` が要る理由**

レポートは、PC が 10 ms ごとに問い合わせてきたときに、まとめて渡される(全体の流れの図)。前のレポートがまだ渡されていないうちに次を送ろうとすると、送れずに失われる。`tud_hid_ready()` で空きを確かめ、空いていなければ後回しにする。`hid_task()` の `pending` は、この後回しを覚えておくためのもの。

</details>

## 課題 3:ショートカットを割り当てる

`send_keyboard_report()` を書き換えて、SW1 を **Ctrl+C**(コピー)、SW2 を **Ctrl+V**(貼り付け)にする。

**できたら**:メモ帳で文字を選んで SW1 を押し、別の場所で SW2 を押すと、貼り付けられる。

**確かめること**
1. Ctrl のような**修飾キー**は、キーの配列ではなく、別の引数で送る。修飾キーの値が、1 ビットずつ別のキーを表していることを `hid.h` で確かめる。
2. SW1 と SW2 を同時に押したとき、レポートはどうなるべきかを考えて、そのとおりに作る。
3. キーの配列が 6 個あるのはなぜかを考える。

<details>
<summary>答えに近いヒント</summary>

- 修飾キーは `KEYBOARD_MODIFIER_LEFTCTRL` のような値で、`|`(ビットごとの OR)で組み合わせる。Ctrl+Shift なら `KEYBOARD_MODIFIER_LEFTCTRL | KEYBOARD_MODIFIER_LEFTSHIFT`。
- キーは `HID_KEY_C` と `HID_KEY_V`。
- 同時に押したときは、修飾キーは Ctrl、キーの配列には C と V の両方を入れる。配列の何番目に入れたかを数える変数を用意すると書きやすい。

</details>

<details>
<summary>答えと解説(できてから、または答え合わせに開く)</summary>

**答え**

```c
static bool send_keyboard_report(bool sw1, bool sw2) {
    if (!tud_hid_ready()) {
        return false;
    }
    uint8_t modifier = 0;
    uint8_t keycode[6] = {0};
    int n = 0;                                // keycode に入れた数
    if (sw1) {
        modifier |= KEYBOARD_MODIFIER_LEFTCTRL;
        keycode[n++] = HID_KEY_C;
    }
    if (sw2) {
        modifier |= KEYBOARD_MODIFIER_LEFTCTRL;
        keycode[n++] = HID_KEY_V;
    }
    return tud_hid_keyboard_report(0, modifier, keycode);
}
```

**解説 1:修飾キーはビットで表す(確かめること 1)**

修飾キーの 1 バイトは、8 個のキーのオンオフを 1 ビットずつ表す。

| ビット | 7 | 6 | 5 | 4 | 3 | 2 | 1 | 0 |
|---|---|---|---|---|---|---|---|---|
| キー | 右 GUI | 右 Alt | 右 Shift | 右 Ctrl | 左 GUI | 左 Alt | 左 Shift | 左 Ctrl |

GUI は Windows キー。`|` で OR すると、複数の修飾キーを同時に押した状態を表せる。ふつうのキーと違って 6 個の枠を使わないので、修飾キーをいくつ押しても枠は減らない。

**解説 2:同時押し(確かめること 2)**

レポートは「今押されているキー全部」を表すので、両方押したら両方を入れる。片方だけを入れると、もう一方が離されたと PC に伝わってしまう。

PC には「Ctrl を押しながら C と V を押した」と伝わる。どう動くかはアプリ次第(メモ帳では、後から押されたほうが効くことが多い)。

**解説 3:6 個の枠(確かめること 3)**

ブートキーボードの形では、ふつうのキーを同時に 6 個まで送れる(**6 キーロールオーバー**)。7 個目を押したときは、すべての枠を「多すぎる」という印(`0x01`)で埋めて送る決まりになっている。ゲーム用のキーボードは、レポートディスクリプタを工夫して、もっと多くのキーを同時に送れるようにしている。

</details>

## 課題 4:Caps Lock を Pico の LED に表示する

PC からキーボードへも、データが送られてくる。キーボードの Caps Lock や Num Lock のランプは、キーボードが自分で決めているのではなく、**PC から「点けて」と言われて点けている**。`tud_hid_set_report_cb()` を実装し、Caps Lock がオンの間は Pico の LED を点ける。

**できたら**:PC のキーボードで Caps Lock を切り替えると(日本語キーボードでは `Shift` + `英数`)、Pico の LED も点いたり消えたりする。

**確かめること**
1. `tud_hid_set_report_cb()` にブレークポイントを置いて Caps Lock を切り替え、`report_type`、`buffer[0]`、`bufsize` の値を見る(止めすぎると USB が外れるので、見たらすぐ続行する)。
2. Num Lock も切り替えて、`buffer[0]` のどのビットが変わるかを見る。
3. PC 本体のキーボードで Caps Lock を切り替えても Pico の LED が変わるのはなぜかを考える。

<details>
<summary>答えに近いヒント</summary>

- PC から来るのは「出力レポート」(`report_type` が `HID_REPORT_TYPE_OUTPUT`)で、1 バイト。各ビットがランプ 1 つを表す。
- Caps Lock のビットは `hid.h` の `KEYBOARD_LED_CAPSLOCK`。`buffer[0] & KEYBOARD_LED_CAPSLOCK` が 0 でなければオン。
- `bufsize` が 1 以上あることを確かめてから `buffer[0]` を読む。
- `TUD_HID_REPORT_DESC_KEYBOARD()` には、このランプ用の 1 バイトの説明も入っている(課題 1 では使っていなかった部分)。

</details>

<details>
<summary>答えと解説(できてから、または答え合わせに開く)</summary>

**答え**

```c
void tud_hid_set_report_cb(uint8_t instance, uint8_t report_id, hid_report_type_t report_type,
                           uint8_t const *buffer, uint16_t bufsize) {
    (void)instance;
    (void)report_id;
    if (report_type == HID_REPORT_TYPE_OUTPUT && bufsize >= 1) {
        bool caps = (buffer[0] & KEYBOARD_LED_CAPSLOCK) != 0;
        gpio_put(LED_PIN, caps);
        printf("CapsLock=%d\n", caps);
    }
}
```

**解説 1:ランプのビット(確かめること 1・2)**

| ビット | 4 | 3 | 2 | 1 | 0 |
|---|---|---|---|---|---|
| ランプ | Kana | Compose | Scroll Lock | Caps Lock | Num Lock |

Caps Lock だけがオンなら `buffer[0]` は `0x02`、Num Lock も一緒にオンなら `0x03`。

**解説 2:なぜ PC 本体のキーボードでも変わるか(確かめること 3)**

Caps Lock が今オンかどうかを覚えているのは、キーボードではなく **PC(Windows)** のほう。どのキーボードで Caps Lock を押しても、Windows は自分の状態を切り替えたうえで、つながっている**すべてのキーボード**に「ランプをこうして」と出力レポートを送る。そのため、ランプがいつも PC の状態とそろう。

**解説 3:コールバックの中で `printf` してよいか**

02・03 では「割り込みの中で `printf` を使わない」としていた。TinyUSB のコールバックは、割り込みの中ではなく、`main()` のループの `tud_task()` の中から呼ばれる。そのため、ここでは `printf` を使っても `main` で使うのと同じ扱いになる。ただし時間がかかると USB の返事が遅れるので、長い処理はしない。

</details>

## 分かったら次へ

- 長押しで別のショートカットにする(02 の「分かったら次へ」の長押し判定と組み合わせる)。
- SW2 で文字列(たとえば `hello`)を打つ。1 文字ずつ「押す → 離す」のレポートを送る必要があり、その間も `tud_task()` を止めないように、ループの周回ごとに 1 つずつ進める(**状態機械**)形にする。
- マウスにする。`TUD_HID_REPORT_DESC_MOUSE()` と `tud_hid_mouse_report()` を使う。
- 次は [05 Pico 2 枚で通信](../05-comm/README.md)。
