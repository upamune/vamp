# vamp ／ 夜勤の配達員

[9種類を同時に再生](gallery.gif) · [静止画で見る](gallery.png) · [スプライトシート](atlas.png) · [ブランドガイド](../README.md)

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="gallery.png">
  <img src="gallery.gif" alt="上段は待機、飛行、手渡し。中段はウインク、着信、昼寝。下段は速達、逆さ寝、ハート。">
</picture>

## 個別に使う

[A06 の基本形](../identity/pixel.svg)から描き起こした、墨色・紙色・朱赤の3色のドット絵。各 PNG は 40 × 36 px、各 GIF は6倍の 240 × 216 px。どちらも背景は透過。墨色の背景に置くと、紙色の輪郭と赤いスカーフがくっきり見える。

| 行 | しぐさ | 静止画 | ループ |
| --- | --- | --- | --- |
| 01 | 半目で浮かび、ときどき耳を動かす | [待機](still/idle.png) | [Idle](loops/idle.gif) |
| 02 | 目を細め、翼を上下に振る | [飛行](still/flight.png) | [Flight](loops/flight.gif) |
| 03 | 笑顔で手紙を差し出す | [手渡し](still/delivery.png) | [Delivery](loops/delivery.gif) |
| 04 | 片翼を上げて合図する | [ウインク](still/wink.png) | [Wink](loops/wink.gif) |
| 05 | 知らせに気づいて目を見開く | [着信](still/incoming.png) | [Incoming](loops/incoming.gif) |
| 06 | バッグを掛けたまま丸くなって眠る | [昼寝](still/nap.png) | [Nap](loops/nap.gif) |
| 07 | 前傾姿勢で風を切る | [速達](still/express.png) | [Express](loops/express.gif) |
| 08 | 逆さにぶら下がり、薄目を開ける | [逆さ寝](still/roost.png) | [Roost](loops/roost.gif) |
| 09 | 目がハートになり、小さなハートが浮かぶ | [ハート](still/love.png) | [Love](loops/love.gif) |

## コマを編集する

[透過 PNG のスプライトシート](atlas.png) は 1280 × 324 px。上の表と同じ順に9行、各行は左から32コマ。余白と間隔はともに 0 px。40 × 36 px で分割し、1コマ 100 ms で再生すると、3.2 秒で先頭に戻る。同じ絵が続く部分は動きを止めるための間なので、編集時にも残す。

拡大には最近傍法を使い、整数倍で表示する。動きを減らす設定では各行の先頭と同じ静止画を使う。
