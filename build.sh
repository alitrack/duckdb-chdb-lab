set -euo pipefail
mkdir -p .cache web/vendor
fetch() {
  if [ ! -s ".cache/$1" ]; then
    curl -fsSL --connect-timeout 15 --max-time 180 --retry 3 -H "Accept: application/vnd.github.raw+json" "$2" -o ".cache/$1.part"
    mv ".cache/$1.part" ".cache/$1"
  fi
}
fetch ch.tgz https://registry.npmjs.org/chdb-wasm/-/chdb-wasm-0.4.0.tgz
fetch duck.tgz https://registry.npmjs.org/@duckdb/duckdb-wasm/-/duckdb-wasm-1.32.0.tgz
printf '%s  .cache/ch.tgz\n' c49f7af6133bf9eaaadcd6cf7edae63692789846db6f9fc48a30d7a181cf2401 | sha256sum -c -
printf '%s  .cache/duck.tgz\n' 13c29d80888b795cb493b281685d3d3e1738db2fad50d419e2884c6585789722 | sha256sum -c -
tar xzf .cache/ch.tgz -C web/vendor --strip-components=2 package/dist/{index.js,async.js,platform.js,bindings.js,worker.js,status.js,st/chdb.mjs,st/chdb.wasm}
tar xzf .cache/ch.tgz -C web/vendor --strip-components=1 package/LICENSE
tar xzf .cache/duck.tgz -C web/vendor --strip-components=2 package/dist/duckdb-eh.wasm package/dist/duckdb-browser-eh.worker.js
for file in duckdb-wasm apache-arrow flatbuffers tslib; do
  fetch "$file.esm.js" "https://api.github.com/repos/alitrack/stocks-parquet-demo/contents/web/vendor/$file.esm.js?ref=9d20ff355572e4a0a62c51a8dc74c6c79575e0e0"
  cp ".cache/$file.esm.js" web/vendor/
done
fetch parquet.wasm https://extensions.duckdb.org/v1.4.3/wasm_eh/parquet.duckdb_extension.wasm
printf '%s  .cache/parquet.wasm\n' 22765c8f7dc741cda2b571a66ac7bb355295d7d69a6c37e5315b265672984f55 | sha256sum -c -
install -Dm644 .cache/parquet.wasm web/extensions/v1.4.3/wasm_eh/parquet.duckdb_extension.wasm
fetch json.wasm https://extensions.duckdb.org/v1.4.3/wasm_eh/json.duckdb_extension.wasm
printf '%s  .cache/json.wasm\n' b997276c8e15cc3ebdeda340d73d15dc1c4f4755ad281280451cb0a2f79302e9 | sha256sum -c -
install -Dm644 .cache/json.wasm web/extensions/v1.4.3/wasm_eh/json.duckdb_extension.wasm
cd web/vendor
sha256sum -c ../../assets.sha256
