# vamp ルーター

[router.blend](router.blend) は公開サイトのモデルプール図に使う。手前のロゴは [Express](../identity/vamp-dark.svg) から作成。2 本のアンテナはコウモリの耳、筐体の赤いラインはスカーフをモチーフにした。

| Blender のフレーム | 点灯するランプ | 透過 WebP |
| --- | --- | --- |
| 1 | 上段の RouterPlus Pass | [router-pass.webp](router-pass.webp) |
| 2 | 下段の Fireworks Nexus | [router-nexus.webp](router-nexus.webp) |
| 3 | 両方とも消灯 | [router-off.webp](router-off.webp) |

Blender 5.2.1 LTS の Cycles で各フレームを 640 × 544 px の透過 PNG としてレンダリングし、`cwebp -m 6 -q 88` で変換する。ランプは選択中の経路を表す。両方のプランが使えるときは上段だけ点灯する。
