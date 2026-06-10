use wasm_bindgen::prelude::*;
use rustfft::{FftPlanner, num_complex::Complex};
use std::f64::consts::PI;

#[wasm_bindgen]
pub struct AnalysisResult {
    xml: String,
    root_midi: i32,
    root_freq: f64,
    harmonics: Vec<f64>,
}

#[wasm_bindgen]
impl AnalysisResult {
    #[wasm_bindgen(getter)]
    pub fn xml(&self) -> String { self.xml.clone() }
    #[wasm_bindgen(getter)]
    pub fn root_midi(&self) -> i32 { self.root_midi }
    #[wasm_bindgen(getter)]
    pub fn root_freq(&self) -> f64 { self.root_freq }
    #[wasm_bindgen(getter)]
    pub fn harmonics(&self) -> Vec<f64> { self.harmonics.clone() }
}

#[wasm_bindgen]
pub fn process_audio_to_xml(samples: &[f32], sample_rate: f64, ensemble_type: &str) -> AnalysisResult {
    let n = samples.len();
    let mut planner = FftPlanner::new();
    let fft = planner.plan_fft_forward(n);

    // 1. Apply Hann Windowing
    // This prevents "spectral leakage," which can cause low-frequency 
    // notes to bleed into neighboring bins (e.g., C2 bleeding into B1).
    let mut buffer: Vec<Complex<f64>> = samples.iter().enumerate()
        .map(|(i, &s)| {
            let window = 0.5 * (1.0 - (2.0 * PI * i as f64 / (n as f64 - 1.0)).cos());
            Complex { re: s as f64 * window, im: 0.0 }
        }).collect();
    
    fft.process(&mut buffer);

    let magnitudes: Vec<f64> = buffer[..n / 2].iter()
        .map(|c| (c.re * c.re + c.im * c.im).sqrt())
        .collect();
    
    // 2. Harmonic Product Spectrum (HPS) for Root Detection
    let mut hps = magnitudes.clone();
    for i in 2..=3 {
        for j in 0..(magnitudes.len() / i) {
            hps[j] *= magnitudes[j * i];
        }
    }

    let min_bin = (30.0 * n as f64 / sample_rate) as usize;
    let mut max_idx = min_bin;
    for i in min_bin..hps.len() {
        if hps[i] > hps[max_idx] { max_idx = i; }
    }

    // 3. Parabolic Interpolation for Sub-Bin Accuracy
    // Instead of just taking the "closest" bin, we look at the neighbors 
    // to find the mathematical peak between them.
    let mut refined_idx = max_idx as f64;
    if max_idx > 0 && max_idx < hps.len() - 1 {
        // Use log-magnitude for the interpolation parabola
        let alpha = hps[max_idx - 1].max(1e-10).ln();
        let beta = hps[max_idx].max(1e-10).ln();
        let gamma = hps[max_idx + 1].max(1e-10).ln();
        let p = 0.5 * (alpha - gamma) / (alpha - 2.0 * beta + gamma);
        if p.is_finite() {
            refined_idx = max_idx as f64 + p;
        }
    }

    let root_freq = refined_idx * sample_rate / n as f64;
    let root_midi = (12.0 * (root_freq / 440.0).log2() + 69.0).round() as i32;

    // 4. Harmonic Extraction for Score
    let mut peaks: Vec<(f64, f64)> = magnitudes.iter().enumerate()
        .map(|(i, &amp)| (i as f64 * sample_rate / n as f64, amp))
        .collect();
    peaks.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal));

    let top_harmonics_data: Vec<(f64, f64)> = peaks.iter().take(8).cloned().collect();
    let top_freqs: Vec<f64> = top_harmonics_data.iter().map(|p| p.0).collect();
    
    let xml_output = generate_ensemble_xml(top_harmonics_data, ensemble_type);

    AnalysisResult {
        xml: xml_output,
        root_midi,
        root_freq,
        harmonics: top_freqs, 
    }
}

fn generate_ensemble_xml(harmonics: Vec<(f64, f64)>, ensemble_type: &str) -> String {
    let mut xml = String::from(r#"<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="4.0">
  <part-list>"#);

    let part_names = if ensemble_type == "strings" {
        vec!["Violin I", "Violin II", "Viola", "Cello"]
    } else {
        vec!["Flute", "Oboe", "Clarinet", "Bassoon"]
    };

    for (i, name) in part_names.iter().enumerate() {
        xml.push_str(&format!(r#"<score-part id="P{}"><part-name>{}</part-name></score-part>"#, i + 1, name));
    }
    xml.push_str("</part-list>");

    for (i, (freq, amp)) in harmonics.iter().take(part_names.len()).enumerate() {
        let midi_raw = 12.0 * (freq / 440.0).log2() + 69.0;
        let midi_rounded = midi_raw.round() as i32;
        let cents_dev = midi_raw - midi_rounded as f64;

        let step_names = ["C", "C", "D", "D", "E", "F", "F", "G", "G", "A", "A", "B"];
        let step = step_names[(midi_rounded.rem_euclid(12)) as usize];
        let octave = (midi_rounded / 12) - 1;
        
        let dynamic = if *amp > 0.8 { "f" } else if *amp > 0.4 { "mf" } else { "p" };

        xml.push_str(&format!(r#"
  <part id="P{}">
    <measure number="1">
      <attributes><divisions>1</divisions><clef><sign>{}</sign><line>{}</line></clef></attributes>
      <direction placement="below">
        <direction-type><dynamics><{}/></dynamics></direction-type>
      </direction>
      <note>
        <pitch>
          <step>{}</step>
          <alter>{:.2}</alter>
          <octave>{}</octave>
        </pitch>
        <duration>4</duration>
        <type>whole</type>
      </note>
    </measure>
  </part>"#, 
            i + 1, 
            if octave < 4 { "F" } else { "G" }, if octave < 4 { "4" } else { "2" },
            dynamic, step, cents_dev, octave
        ));
    }

    xml.push_str("</score-partwise>");
    xml
}