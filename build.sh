#!/usr/bin/env bash

# Exit immediately if any command fails
set -e

echo "=== Installing Rust Toolchain ==="
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y
source "$HOME/.cargo/env"

echo "=== Installing wasm-pack ==="
curl https://rustwasm.github.io/wasm-pack/installer/init.sh -sSf | sh

echo "=== Building WebAssembly Engine in its Subdirectory ==="
# Step into your separate WASM workspace folder
cd wasm-core
# Build the package (this creates the pkg folder right inside wasm-core)
wasm-pack build --target web
# Step back out to the root repository level
cd ..

echo "=== Installing Node Dependencies ==="
npm install

echo "=== Building Next.js Application ==="
npm run build