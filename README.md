# Spectral Engine

An interactive desktop audio analysis application that transforms audio waveforms into microtonal arrangements for ensembles. Powered by a high-performance **Rust + WebAssembly** DSP engine and a sleek, zero-scrollbar **Next.js + Tailwind CSS** DAW-inspired interface.

---

## 🚀 Features

* **Zero-Scroll Desktop Layout:** A unified dashboard experience that locks to the viewport, ensuring maximum horizontal and vertical space utility like a native application.
* **High-DPI Waveform Canvas:** Smooth, automatic resolution-scaling waveform renderer tracking precise fragment selections in real time.
* **WASM Spectral Analyzer:** Sub-millisecond Harmonic Product Spectrum (HPS) audio parsing compiled directly from native Rust.
* **Audio Monitoring Toolkit:** Audition raw selections seamlessly with independent, native Web Audio API loop controls.
* **Ensemble Exporter:** Instantly map discovered harmonic peaks to woodwind octet or string quartet configurations and download standard microtonal MusicXML.

---

## 🛠️ Tech Stack

* **Frontend:** Next.js, React, Tailwind CSS, Lucide Icons, HTML5 Canvas API
* **DSP Core:** Rust, `wasm-pack`, `rustfft` (Fast Fourier Transform)

---

## 📦 Installation & Setup

### Prerequisites

* Node.js (v18+)
* Rust & `wasm-pack` (`cargo install wasm-pack`)

### 1. Build the WebAssembly Package

Navigate to your Rust source directory (where `Cargo.toml` resides) and run:

```bash
wasm-pack build --target web

```

Ensure the compiled output is directed or linked to the `/pkg` directory in the root of your Next.js project.

### 2. Install Frontend Dependencies

```bash
npm install
# or
yarn install

```

### 3. Run the Development Server

```bash
npm run dev

```

Open [http://localhost:3000](http://localhost:3000) in your desktop browser to explore the engine.

---

## 🗺️ Project Roadmap

### Phase 1: DSP Core Precision (Next Up)

* [ ] **Parabolic Peak Interpolation:** Transition from basic discrete FFT bins to log-parabolic peak detection to eliminate frequency "jitter" and achieve sub-cent accuracy.
* [ ] **Windowing Functions:** Implement a Hann/Hamming window processor over the incoming audio samples to suppress spectral leakage and isolate pure upper partials.
* [ ] **Peak Pruning Filter:** Filter out secondary sidebands and near-neighbor noise within 50 cents of primary targets to avoid redundant instrument assignments.

### Phase 2: Orchestration & Musical Intelligence

* [ ] **Dynamic Clef & Range Guardrails:** Smartly allocate lines across specialized instrument registers (e.g., Alto Clef for Violas, Bass Clef for Bassoons) natively within the generated score.
* [ ] **Instrument Transposition Engine:** Automatically apply written pitch transpositions (e.g., Clarinet in $B\flat$, Horn in $F$) inside the exported MusicXML layout.
* [ ] **Partial Annotations:** Insert harmonic markers (e.g., "3rd Partial") and explicit microtonal deviation labels directly into notation software via XML tags.

### Phase 3: Enhanced UI/UX Interactions

* [ ] **Multi-selection Timeline:** Allow users to slice multiple blocks across the timeline to generate chronological, multi-measure compositions.
* [ ] **Interactive 3D Spectrogram:** Integrate a WebGL waterfall grid behind the canvas to visualize the distribution of harmonics visually over time.
* [ ] **Live Synthesizer Mixer:** Introduce sliders to adjust individual gains for each generated sine oscillator when auditing the synthesized root pitch.