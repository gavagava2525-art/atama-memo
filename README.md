# あたまのメモ

思いついたことを文字・声・写真で残し、メモどうしや読んだ本とのつながりをたどるアプリです。オフラインで動きます（本の情報をさがすときだけ、openBD と Google ブックスに問い合わせます）。「考える」では、問いや予想とのズレを順番に考えてメモに残せます。「Claudeに渡す」は、選んだメモだけを確認してからコピーします（アプリが自動で送ることはありません）。メモは使っている端末のブラウザの中だけに保存され、このリポジトリには入りません。

- `docs/` 公開するファイル。GitHub Pages の公開元に `main` の `/docs` を指定します。
- `src/` 元のコード。`npm install` のあと `node build.mjs` で `docs/`（公開版）と `dist/`（1ファイル版）を作り直します。

写真の文字起こしは、PaddleOCR の PP-OCRv6 small（Apache License 2.0）を ONNX Runtime Web（MIT License）で動かしています。写真は端末の外に送りません。ライセンスは `licenses/`、モデルの変換方法は `ocr/convert.py` にあります。

「つながり」の言葉の近さには、日本語単語ベクトル chiVe 1.3（Works Applications、Apache License 2.0）の上位語を縮めたものを使っています。作り方は `kotoba/convert.py` にあります。
