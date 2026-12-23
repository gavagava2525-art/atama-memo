# あたまのメモ

思いついたことを文字・声・写真で残し、メモどうしや読んだ本とのつながりをたどるアプリです。オフラインで動きます（本の情報をさがすときだけ、openBD と Google ブックスに問い合わせます）。メモは使っている端末のブラウザの中だけに保存され、このリポジトリには入りません。

- `docs/` 公開するファイル。GitHub Pages の公開元に `main` の `/docs` を指定します。
- `src/` 元のコード。`npm install` のあと `node build.mjs` で `docs/` を作り直します。

写真の文字起こしに Tesseract.js / Tesseract（Apache License 2.0、`licenses/`）を使っています。
