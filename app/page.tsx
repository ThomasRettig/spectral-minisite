"use client";

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Inter } from 'next/font/google';
import { 
  Upload, Download, Music, Activity, Settings2, FileAudio, 
  AudioWaveform, Clock, MoveHorizontal, Play, Square, Volume2, Repeat
} from 'lucide-react';

const inter = Inter({ subsets: ['latin'] });

const loadWasm = () => import('../wasm-core/pkg/wasm_core');

export default function SpectralMinisite() {
  const [file, setFile] = useState<File | null>(null);
  const [ensemble, setEnsemble] = useState<string>("woodwinds");
  const [isProcessing, setIsProcessing] = useState(false);
  const [xmlData, setXmlData] = useState<string | null>(null);
  const [rootPitch, setRootPitch] = useState<{ midi: number; freq: number; harmonics: number[] } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isLooping, setIsLooping] = useState(false);
  
  const [duration, setDuration] = useState(0);
  const [startTime, setStartTime] = useState(0);
  const [windowSize, setWindowSize] = useState(1.0); 
  const [fullBuffer, setFullBuffer] = useState<Float32Array | null>(null);

  const canvasContainerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const activeSourceRef = useRef<AudioBufferSourceNode | OscillatorNode[] | null>(null);

  const midiToName = (midi: number) => {
    const names = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
    return `${names[midi % 12]}${Math.floor(midi / 12) - 1}`;
  };

  const stopPreview = () => {
    if (activeSourceRef.current) {
      if (Array.isArray(activeSourceRef.current)) {
        activeSourceRef.current.forEach(osc => osc.stop());
      } else {
        activeSourceRef.current.stop();
      }
      activeSourceRef.current = null;
    }
  };

  const playOriginalSelection = () => {
    if (!fullBuffer) return;
    stopPreview();
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    
    // Create a buffer for just the selected fragment
    const playBuffer = ctx.createBuffer(1, Math.floor(windowSize * ctx.sampleRate), ctx.sampleRate);
    const startIdx = Math.floor(startTime * ctx.sampleRate);
    playBuffer.copyToChannel(fullBuffer.slice(startIdx, startIdx + playBuffer.length), 0);
    
    const source = ctx.createBufferSource();
    source.buffer = playBuffer;
    source.connect(ctx.destination);
    
    // Apply loop state
    source.loop = isLooping;
    
    source.start();
    activeSourceRef.current = source;
  };

  const playSynthesizedResult = () => {
    if (!rootPitch) return;
    stopPreview();
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const oscillators: OscillatorNode[] = [];
    
    rootPitch.harmonics.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      gain.gain.setValueAtTime(0.1 / (i + 1), ctx.currentTime);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      oscillators.push(osc);
    });
    
    activeSourceRef.current = oscillators;
    if (!isLooping) {
        setTimeout(() => stopPreview(), 1500);
    }
  };

  const loadAudioFile = async (selectedFile: File) => {
    if (!selectedFile.type.startsWith('audio/')) {
      alert("Invalid file format. Please upload an audio file.");
      return;
    }

    setXmlData(null);
    setRootPitch(null);
    setStartTime(0);
    setFile(selectedFile);
    try {
      const audioCtx = new AudioContext();
      const arrayBuffer = await selectedFile.arrayBuffer();
      const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);
      setDuration(audioBuffer.duration);
      setFullBuffer(audioBuffer.getChannelData(0));
      setWindowSize(Math.min(audioBuffer.duration, 1.0));
    } catch (err) {
      console.error("Error decoding audio:", err);
      alert("Could not decode audio file.");
    }
  };

  const processAudio = async () => {
    if (!file || !fullBuffer) return;
    setIsProcessing(true);
    try {
      const wasmModule = await loadWasm();
      await wasmModule.default();
      const sampleRate = 44100; 
      const startSample = Math.floor(startTime * sampleRate);
      const endSample = startSample + Math.floor(windowSize * sampleRate);
      const slicedData = fullBuffer.slice(startSample, endSample);

      const result = wasmModule.process_audio_to_xml(slicedData, sampleRate, ensemble);
      
      const harmonicData = result.harmonics;
      if (!harmonicData) {
        console.error("WASM returned undefined for harmonics.");
        return;
      }

      setXmlData(result.xml);
      setRootPitch({ 
        midi: result.root_midi, 
        freq: result.root_freq,
        harmonics: [...harmonicData] 
      });
    } catch (err) { console.error(err); } finally { setIsProcessing(false); }
  };

  const drawWaveform = useCallback(() => {
    if (!fullBuffer || !canvasRef.current || !canvasContainerRef.current) return;
    
    const canvas = canvasRef.current;
    const container = canvasContainerRef.current;
    const ctx = canvas.getContext('2d')!;
    
    const dpr = window.devicePixelRatio || 1;
    const rect = container.getBoundingClientRect();
    
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);
    canvas.style.width = `${rect.width}px`;
    canvas.style.height = `${rect.height}px`;

    const w = rect.width;
    const h = rect.height;
    const amp = h / 2;

    ctx.clearRect(0, 0, w, h);
    
    ctx.beginPath();
    ctx.strokeStyle = '#1e293b'; 
    ctx.lineWidth = 1;
    const step = Math.ceil(fullBuffer.length / w);
    for (let i = 0; i < w; i++) {
        ctx.lineTo(i, amp + fullBuffer[i * step] * amp);
    }
    ctx.stroke();

    const startX = (startTime / duration) * w;
    const windowW = (windowSize / duration) * w;
    
    ctx.fillStyle = 'rgba(59, 130, 246, 0.15)'; 
    ctx.fillRect(startX, 0, windowW, h);
    ctx.strokeStyle = '#3b82f6';
    ctx.lineWidth = 2;
    ctx.strokeRect(startX, 0, windowW, h);
  }, [fullBuffer, startTime, windowSize, duration]);

  useEffect(() => { 
    drawWaveform(); 
    window.addEventListener('resize', drawWaveform);
    return () => window.removeEventListener('resize', drawWaveform);
  }, [drawWaveform]);

  return (
    <div className={`h-screen w-screen overflow-hidden flex flex-col bg-[#05070a] text-slate-300 ${inter.className}`}>
      
      <nav className="h-16 flex-shrink-0 border-b border-white/5 px-6 flex justify-between items-center bg-[#05070a]/90 backdrop-blur-xl z-50">
        <div className="flex items-center gap-3 cursor-default">
          <div className="w-7 h-7 bg-blue-600 rounded flex items-center justify-center shadow-lg shadow-blue-900/40">
            <Music size={14} className="text-white" />
          </div>
          <span className="text-[11px] font-bold tracking-[0.25em] text-white uppercase">Spectral Engine</span>
        </div>
        <div className="flex items-center gap-4">
          <div className="text-[10px] font-mono text-blue-400 bg-blue-500/5 px-3 py-1.5 rounded-full border border-blue-500/10 cursor-default flex items-center gap-2">
             <Clock size={12} className="opacity-50" />
             {startTime.toFixed(3)}s <span className="opacity-30 mx-1">→</span> {(startTime + windowSize).toFixed(3)}s
          </div>
        </div>
      </nav>

      <main className="flex-1 min-h-0 flex gap-6 p-6">
        
        {/* Left Column: Timeline */}
        <div className="flex-[7] min-w-0 flex flex-col bg-slate-900/30 border border-white/5 rounded-2xl overflow-hidden shadow-2xl relative">
          
          <div className="h-14 flex-shrink-0 px-6 border-b border-white/5 flex justify-between items-center bg-white/[0.01]">
            <div className="flex items-center gap-3 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">
              <AudioWaveform size={14} className="text-blue-500" />
              Signal Timeline
            </div>
            {file && (
              <div className="flex items-center gap-4">
                <span className="text-[10px] font-mono text-slate-500 bg-black/20 px-2.5 py-1 rounded-md border border-white/5 truncate max-w-[200px]">
                  {file.name}
                </span>
                <label className="text-[10px] uppercase font-bold tracking-[0.1em] text-blue-400 cursor-pointer hover:text-blue-300 transition-colors bg-blue-500/10 hover:bg-blue-500/20 px-3 py-1.5 rounded-lg active:scale-95 border border-blue-500/20">
                  Load New File
                  <input type="file" accept="audio/*" onChange={(e) => e.target.files && loadAudioFile(e.target.files[0])} className="hidden" />
                </label>
              </div>
            )}
          </div>

          <div 
            ref={canvasContainerRef}
            className="flex-1 min-h-0 relative bg-[#020408]"
            onDrop={(e) => { e.preventDefault(); setIsDragging(false); if (e.dataTransfer.files[0]) loadAudioFile(e.dataTransfer.files[0]); }} 
            onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
            onDragLeave={() => setIsDragging(false)}
          >
            {!file ? (
              <label className={`absolute inset-0 flex flex-col items-center justify-center cursor-pointer transition-all duration-300 m-6 rounded-xl border-2 border-dashed ${
                isDragging ? "border-blue-500 bg-blue-500/5 scale-[0.99]" : "border-white/10 hover:border-blue-500/30 hover:bg-white/[0.02]"
              }`}>
                <div className={`p-5 rounded-full border transition-all duration-300 mb-4 ${
                  isDragging ? "bg-blue-600 border-blue-400 shadow-lg shadow-blue-500/20" : "bg-white/5 border-white/10"
                }`}>
                  <Upload className={`w-6 h-6 transition-colors ${isDragging ? "text-white" : "text-slate-500"}`} />
                </div>
                <span className="text-[10px] uppercase tracking-[0.2em] font-bold text-slate-500 transition-colors">
                  {isDragging ? "Drop Audio Here" : "Drag & Drop or Click to Upload"}
                </span>
                <input type="file" accept="audio/*" className="hidden" onChange={(e) => e.target.files && loadAudioFile(e.target.files[0])} />
              </label>
            ) : (
              <canvas ref={canvasRef} className="absolute inset-0 cursor-crosshair" />
            )}
          </div>

          {file && (
            <div className="h-20 flex-shrink-0 grid grid-cols-2 gap-8 px-8 border-t border-white/5 bg-black/20 items-center">
              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <label className="text-[9px] uppercase font-bold text-slate-500 tracking-[0.2em] flex items-center gap-2 cursor-pointer">
                    Start Position
                  </label>
                  <span className="text-[10px] font-mono text-blue-400">{startTime.toFixed(3)}s</span>
                </div>
                <input 
                  type="range" min="0" max={duration - windowSize} step="0.001" 
                  value={startTime} onChange={(e) => setStartTime(parseFloat(e.target.value))} 
                  className="w-full h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-blue-500 hover:accent-blue-400 focus:outline-none transition-all" 
                />
              </div>
              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <label className="text-[9px] uppercase font-bold text-slate-500 tracking-[0.2em] flex items-center gap-2 cursor-pointer">
                    Window Size
                  </label>
                  <span className="text-[10px] font-mono text-emerald-400">{windowSize.toFixed(3)}s</span>
                </div>
                <input 
                  type="range" min="0.05" max={Math.min(5, duration - startTime)} step="0.001" 
                  value={windowSize} onChange={(e) => setWindowSize(parseFloat(e.target.value))} 
                  className="w-full h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-emerald-500 hover:accent-emerald-400 focus:outline-none transition-all" 
                />
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Inspector */}
        <div className="w-[360px] flex-shrink-0 flex flex-col gap-6 overflow-y-auto custom-scrollbar pb-2">
          
          <div className="bg-slate-900/30 border border-white/5 rounded-2xl p-6 flex flex-col gap-4 shadow-xl">
            <div className="flex items-center gap-2 text-white border-b border-white/5 pb-3">
              <Volume2 size={14} className="text-emerald-400" />
              <h2 className="text-[10px] font-bold uppercase tracking-[0.2em]">Audio Monitoring</h2>
            </div>
            
            {/* Playback Controls Grid */}
            <div className="grid grid-cols-4 gap-2">
              <button 
                disabled={!file}
                onClick={() => setIsLooping(!isLooping)} 
                className={`col-span-1 cursor-pointer py-3 rounded-xl flex items-center justify-center transition-all active:scale-[0.98] border ${
                  isLooping 
                  ? "bg-blue-500/20 border-blue-500/50 text-blue-400 shadow-[0_0_15px_rgba(59,130,246,0.2)]" 
                  : "bg-white/5 border-white/5 text-slate-500 hover:bg-white/10"
                }`}
                title="Toggle Loop"
              >
                <Repeat size={14} className={isLooping ? "animate-pulse" : ""} />
              </button>
              
              <button 
                disabled={!file}
                onClick={playOriginalSelection} 
                className="col-span-2 cursor-pointer py-3 bg-white/5 hover:bg-white/10 disabled:opacity-50 disabled:pointer-events-none rounded-xl text-[10px] font-bold uppercase tracking-[0.1em] flex items-center justify-center gap-2 transition-all active:scale-[0.98] text-slate-300 hover:text-white border border-white/5"
              >
                <Play size={12} fill="currentColor" /> Play
              </button>
              
              <button 
                disabled={!file}
                onClick={stopPreview} 
                className="col-span-1 cursor-pointer py-3 bg-red-500/10 hover:bg-red-500/20 disabled:opacity-50 disabled:pointer-events-none text-red-400 rounded-xl text-[10px] font-bold uppercase tracking-[0.1em] flex items-center justify-center transition-all active:scale-[0.98] border border-red-500/20"
              >
                <Square size={12} fill="currentColor" />
              </button>
            </div>
          </div>

          <div className="bg-slate-900/30 border border-white/5 rounded-2xl p-6 flex flex-col gap-5 shadow-xl">
            <div className="flex items-center gap-2 text-white border-b border-white/5 pb-3">
              <Settings2 size={14} className="text-blue-400" />
              <h2 className="text-[10px] font-bold uppercase tracking-[0.2em]">Analysis Config</h2>
            </div>
            
            <div 
              onClick={rootPitch ? playSynthesizedResult : undefined}
              className={`p-5 rounded-2xl flex flex-col gap-2 transition-all border ${
                rootPitch 
                  ? "bg-blue-500/10 border-blue-500/30 hover:border-blue-500/50 hover:bg-blue-500/20 cursor-pointer active:scale-[0.98] shadow-inner" 
                  : "bg-white/[0.02] border-white/5 opacity-50"
              }`} 
            >
              <div className="flex justify-between items-center">
                <span className={`text-[10px] uppercase font-bold tracking-[0.2em] ${rootPitch ? "text-blue-400" : "text-slate-500"}`}>
                  Detected Root
                </span>
                {rootPitch && (
                  <div className="flex items-center gap-1.5 text-[9px] text-blue-400/80 uppercase tracking-widest font-bold">
                    <Play size={10} fill="currentColor"/> Audition
                  </div>
                )}
              </div>
              <div className="flex justify-between items-end mt-1">
                <span className="text-3xl font-black text-white tracking-tight leading-none">
                  {rootPitch ? midiToName(rootPitch.midi) : "--"}
                </span>
                <span className="text-xs font-mono text-slate-400 bg-black/20 px-2 py-1 rounded-md border border-white/5">
                  {rootPitch ? `${rootPitch.freq.toFixed(1)} Hz` : "0.0 Hz"}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-[9px] text-slate-500 uppercase tracking-[0.2em] font-bold px-1 flex cursor-pointer">Ensemble Preset</label>
              <select 
                value={ensemble} 
                onChange={(e) => setEnsemble(e.target.value)} 
                className="w-full bg-[#020408] border border-white/10 hover:border-white/20 px-4 py-3.5 rounded-xl text-[13px] text-slate-200 cursor-pointer focus:outline-none focus:ring-1 focus:ring-blue-500/50 transition-all appearance-none"
              >
                <option value="woodwinds">Woodwind Octet</option>
                <option value="strings">String Quartet</option>
              </select>
            </div>
          </div>

          <div className="flex flex-col gap-3 mt-auto">
            <button 
              onClick={processAudio} 
              disabled={!file || isProcessing} 
              className="w-full py-4 cursor-pointer bg-blue-600 hover:bg-blue-500 disabled:bg-white/5 disabled:text-slate-600 text-white rounded-xl font-bold text-[11px] uppercase tracking-[0.1em] flex items-center justify-center gap-3 transition-all active:scale-[0.98] shadow-lg shadow-blue-900/20 disabled:shadow-none border border-blue-500/50 disabled:border-transparent"
            >
              {isProcessing ? <Activity className="animate-spin" size={16} /> : <FileAudio size={16} />} 
              {isProcessing ? "Analyzing..." : "Analyze Spectrum"}
            </button>
            
            <button 
              onClick={() => { 
                if(xmlData) { 
                  const blob = new Blob([xmlData], {type: 'text/xml'}); 
                  const url = URL.createObjectURL(blob); 
                  const a = document.createElement('a'); 
                  a.href = url; 
                  a.download = 'spectral.musicxml'; 
                  a.click(); 
                } 
              }} 
              disabled={!xmlData} 
              className={`w-full py-4 rounded-xl font-bold text-[11px] uppercase tracking-[0.1em] flex items-center justify-center gap-3 transition-all active:scale-[0.98] ${
                xmlData 
                ? "bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg cursor-pointer shadow-emerald-900/20 border border-emerald-500/50" 
                : "bg-white/5 text-slate-700 opacity-40 pointer-events-none border border-transparent"
              }`}
            >
              <Download size={16} /> Export MusicXML
            </button>
          </div>

        </div>
      </main>
    </div>
  );
}