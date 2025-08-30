# Guitar Tuner - Code Architecture Diagram

## System Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                         User Interface                           │
│  ┌──────────────┐  ┌──────────────┐  ┌────────────────────┐   │
│  │ Tuning       │  │ Theme Toggle │  │ Device Selector    │   │
│  │ Dropdown     │  │              │  │                    │   │
│  └──────────────┘  └──────────────┘  └────────────────────┘   │
│                                                                  │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │                    Visual Display                         │  │
│  │  ┌─────────────┐  ┌──────────────┐  ┌───────────────┐  │  │
│  │  │ Note Name   │  │ Frequency Hz │  │ Needle Meter  │  │  │
│  │  │   (E2)      │  │   (82.41)    │  │   +/- 50¢     │  │  │
│  │  └─────────────┘  └──────────────┘  └───────────────┘  │  │
│  └──────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                      Application Controller                      │
│                           (app.js)                              │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │ • Initialize all modules                                  │  │
│  │ • Coordinate data flow                                   │  │
│  │ • Handle user interactions                              │  │
│  │ • Manage application state                              │  │
│  └──────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
         │                    │                    │
         ▼                    ▼                    ▼
┌──────────────┐   ┌──────────────────┐   ┌──────────────────┐
│ Audio Input  │   │ Pitch Detector   │   │ Tuner Display    │
│ Manager      │   │                  │   │                  │
├──────────────┤   ├──────────────────┤   ├──────────────────┤
│audio-input.js│   │pitch-detector.js │   │tuner-display.js  │
├──────────────┤   ├──────────────────┤   ├──────────────────┤
│ • getUserMedia│   │ • Autocorrelate  │   │ • Canvas render  │
│ • Device enum │   │ • Find frequency │   │ • Needle animate │
│ • Stream mgmt │   │ • Confidence     │   │ • Color coding   │
│ • AudioContext│   │ • Buffer process │   │ • Status text    │
└──────────────┘   └──────────────────┘   └──────────────────┘
         │                    │                    │
         └────────────────────┴────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                        Core Services                            │
├──────────────┬──────────────┬──────────────┬──────────────────┤
│ Tunings      │ Preferences  │ Utils        │ Constants        │
├──────────────┼──────────────┼──────────────┼──────────────────┤
│ tunings.js   │preferences.js│ utils.js     │ (embedded)       │
├──────────────┼──────────────┼──────────────┼──────────────────┤
│ • Tuning def │ • localStorage│ • Note conv  │ • Sample rates   │
│ • Add custom │ • Theme pref  │ • Frequency  │ • Buffer sizes   │
│ • Validation │ • Last tuning │ • Cents calc │ • Thresholds     │
└──────────────┴──────────────┴──────────────┴──────────────────┘
```

## Data Flow Diagram

```
┌──────────────────┐
│ Focusrite Audio  │
│    Interface     │
└────────┬─────────┘
         │ Analog Audio Signal
         ▼
┌──────────────────┐
│   getUserMedia   │
│   Web Audio API  │
└────────┬─────────┘
         │ Digital Audio Stream
         ▼
┌──────────────────┐
│  AudioContext    │
│  (Sample: 48kHz) │
└────────┬─────────┘
         │ Audio Buffer
         ▼
┌──────────────────┐      ┌──────────────────┐
│  AnalyserNode    │─────▶│ FFT Data         │
│  (FFT size:2048) │      │ (visualization)  │
└────────┬─────────┘      └──────────────────┘
         │ Time Domain Data
         ▼
┌──────────────────┐
│ ScriptProcessor/ │
│  AudioWorklet    │
└────────┬─────────┘
         │ Float32Array Buffer
         ▼
┌──────────────────┐
│  Autocorrelation │
│    Algorithm     │
└────────┬─────────┘
         │ Detected Frequency (Hz)
         ▼
┌──────────────────┐
│ Note Detection   │
│ String Matching  │
└────────┬─────────┘
         │ Note + Cents + String
         ▼
┌──────────────────┐
│ Display Update   │
│ • Needle position│
│ • Color state    │
│ • Text values    │
└──────────────────┘
```

## Module Dependencies

```
app.js
  ├── audio-input.js
  │     └── utils.js
  ├── pitch-detector.js
  │     └── utils.js
  ├── tuner-display.js
  │     ├── utils.js
  │     └── tunings.js
  ├── preferences.js
  └── tunings.js
        └── utils.js
```

## State Management Flow

```
┌──────────────────────────────────────────────────────┐
│                  Application State                    │
│                                                       │
│  currentState = {                                    │
│    frequency: 0,        // Real-time frequency       │
│    note: null,         // Detected note             │
│    cents: 0,           // Deviation in cents        │
│    string: -1,         // String index (0-5)        │
│    confidence: 0,      // Detection confidence      │
│    isListening: false, // Audio active flag         │
│    selectedTuning: '', // Current tuning ID         │
│    theme: 'light'      // UI theme                  │
│  }                                                   │
└──────────────────────────────────────────────────────┘
                            │
       ┌────────────────────┼────────────────────┐
       ▼                    ▼                    ▼
┌──────────────┐   ┌──────────────┐   ┌──────────────┐
│ Audio Module │   │ Display Module│   │ Prefs Module │
│              │   │              │   │              │
│ Updates:     │   │ Reads:       │   │ Persists:    │
│ • frequency  │   │ • frequency  │   │ • tuning     │
│ • confidence │   │ • note       │   │ • theme      │
│              │   │ • cents      │   │              │
└──────────────┘   └──────────────┘   └──────────────┘
```

## Event Flow

```
User Action                 Handler                  Result
─────────────────────────────────────────────────────────────
                                                           
Pluck String ──────────▶ Audio Stream ──────▶ Process Buffer
                              │                     │
                              ▼                     ▼
                         Detect Pitch         Calculate Note
                              │                     │
                              └──────┬──────────────┘
                                     ▼
                              Update Display
                                     │
                         ┌───────────┼───────────┐
                         ▼           ▼           ▼
                   Update Needle  Show Note  Color Code

Select Tuning ─────────▶ Update State ──────▶ Recalculate
                              │                     │
                              ▼                     ▼
                         Save to Local         Update Ranges
                            Storage                 │
                                                   ▼
                                            Refresh Display

Toggle Theme ──────────▶ Update CSS ────────▶ Save Preference
                              │                     │
                              ▼                     ▼
                         Apply Classes        Store in Local
                                                 Storage
```

## Error Handling Cascade

```
┌──────────────────┐
│  Try Get Audio   │
└────────┬─────────┘
         │
         ▼
    ┌─────────┐     ┌──────────────────┐
    │ Success │────▶│ Continue to      │
    └─────────┘     │ Audio Pipeline   │
                    └──────────────────┘
         │
    ┌─────────┐
    │ Failure │
    └────┬────┘
         │
         ▼
┌──────────────────┐     ┌──────────────────┐
│ NotAllowedError  │────▶│ Show Permission  │
└──────────────────┘     │ Request Message  │
                         └──────────────────┘
         │
┌──────────────────┐     ┌──────────────────┐
│ NotFoundError    │────▶│ Show No Device   │
└──────────────────┘     │ Found Message    │
                         └──────────────────┘
         │
┌──────────────────┐     ┌──────────────────┐
│ Other Error      │────▶│ Show Generic     │
└──────────────────┘     │ Error Message    │
                         └──────────────────┘
```

## Performance Optimization Points

```
┌─────────────────────────────────────────────────────┐
│                 Optimization Layer                   │
├─────────────────────────────────────────────────────┤
│                                                      │
│  1. Buffer Management                               │
│     • Ring buffer for continuous processing         │
│     • Reuse Float32Arrays                          │
│     • 50% overlap for smooth updates               │
│                                                      │
│  2. Render Optimization                             │
│     • requestAnimationFrame for 60fps              │
│     • Dirty flag to prevent unnecessary renders    │
│     • CSS transforms over canvas where possible    │
│                                                      │
│  3. Processing Optimization                         │
│     • Silence detection to skip processing         │
│     • AudioWorklet for separate thread            │
│     • Throttle update rate to 15Hz                │
│                                                      │
│  4. Memory Management                               │
│     • Object pooling for frequent allocations      │
│     • Clear unused references                      │
│     • Limit history buffer size                    │
│                                                      │
└─────────────────────────────────────────────────────┘
```

## Browser API Integration Points

```
Web Browser APIs
├── MediaDevices API
│   └── getUserMedia() ──────────▶ Audio Input
│
├── Web Audio API
│   ├── AudioContext ────────────▶ Audio Processing
│   ├── AnalyserNode ────────────▶ FFT Analysis
│   └── ScriptProcessor/Worklet ─▶ Custom Processing
│
├── Canvas API
│   └── 2D Context ──────────────▶ Needle Rendering
│
├── Storage API
│   └── localStorage ────────────▶ Preferences
│
├── Animation API
│   └── requestAnimationFrame ───▶ Smooth Updates
│
└── Permissions API
    └── query('microphone') ─────▶ Check Access
```