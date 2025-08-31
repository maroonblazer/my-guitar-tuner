# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Development Commands

This is a vanilla JavaScript web application with automated testing:
- **Development**: Open `index.html` in Firefox (primary browser)
- **Testing**: 
  - Unit Tests: `npm test` (Jest)
  - E2E Tests: `npm run test:e2e` (Playwright)  
  - All Tests: `npm run test:all`
  - Manual testing with electric guitar + Spark 2 USB Audio interface
- **Deployment**: Static files can be served directly from any web server

## Project Architecture

### Technology Stack
- **Frontend**: Vanilla JavaScript (ES6+), HTML5, CSS3
- **Audio Processing**: Web Audio API with getUserMedia() for real-time input
- **Target Platform**: Desktop-only, optimized for Firefox
- **No Dependencies**: Zero external libraries or frameworks

### File Structure
```
/
├── index.html           # Main HTML structure
├── styles.css          # All styling including theme variables
├── js/
│   ├── app.js          # Main application controller
│   ├── audio-input.js  # Audio interface management
│   ├── pitch-detector.js # Autocorrelation algorithm implementation
│   ├── tuner-display.js # Canvas rendering and UI updates
│   ├── tunings.js      # Tuning definitions and management
│   ├── preferences.js  # localStorage persistence
│   └── utils.js        # Helper functions (frequency/note conversion)
```

### Core Components

1. **Audio Pipeline**: Focusrite Interface → getUserMedia() → AudioContext → AnalyserNode → Autocorrelation → Pitch Detection
2. **Pitch Detection**: Uses autocorrelation algorithm (preferred over FFT) for accurate guitar pitch detection
3. **Visual Display**: Canvas-based analog needle meter showing ±50 cents deviation
4. **String Detection**: Auto-identifies which guitar string (E-A-D-G-B-E) based on frequency ranges

### Key Technical Specifications

- **Sample Rate**: 44.1 kHz (default, auto-detect from interface)
- **Buffer Size**: 4096 samples for optimal frequency resolution
- **Detection Range**: 73.42 Hz (D2) to 349.23 Hz (F4)
- **Update Rate**: 15 Hz minimum for pitch detection, 60 fps for UI
- **Latency Target**: < 100ms total
- **Accuracy Target**: ±1 cent

### Audio Configuration
```javascript
const constraints = {
  audio: {
    echoCancellation: false,
    noiseSuppression: false,
    autoGainControl: false,
    latency: 0.01,
    sampleRate: 44100,
    channelCount: 1
  }
};
```

### State Management
Central application state includes:
- currentFrequency, currentNote, currentCents
- detectedString (0-5 for guitar strings)
- selectedTuning, theme, inputDevice
- isListening, confidenceLevel

### Tuning System
Default standard tuning (EADGBE) with framework for custom tunings:
```javascript
{
  name: "Standard",
  strings: [
    { note: "E2", frequency: 82.41 },
    { note: "A2", frequency: 110.00 },
    // ...
  ]
}
```

### Browser Compatibility
- **Primary**: Firefox (latest)
- **Secondary**: Chrome/Chromium with vendor prefix fallbacks
- **Requirements**: Web Audio API, getUserMedia, Canvas 2D, localStorage

### Performance Considerations
- Use AudioWorklet when available, fallback to ScriptProcessor
- Implement silence detection to reduce CPU load
- Canvas rendering optimized with requestAnimationFrame
- Object pooling for frequently allocated buffers

### Testing Approach
- **Automated Tests**:
  - Unit tests (Jest): Frequency conversion, string detection, autocorrelation algorithms
  - E2E tests (Playwright): UI interactions, theme switching, accessibility
  - Coverage reports: `npm run test:coverage`
  - CI/CD ready with both Firefox and Chromium browsers
- **Manual Testing**:
  - Manual testing with actual guitar and Spark 2 USB Audio interface
  - Pure tone frequency accuracy validation with built-in test tone generator
  - Latency measurements with comprehensive performance profiler
  - Cross-string detection accuracy in multiple tunings
  - Real-time debug overlay for audio levels and pitch analysis
  - Automated accuracy testing with guitar frequency sweep

### Debug and Profiling Tools
The application includes comprehensive debugging tools for systematic troubleshooting:

**Debug Overlay**: Real-time display of audio levels, pitch detection metrics, autocorrelation analysis, and waveform visualization
- Access via "Debug Info" button or Ctrl+D
- Shows RMS/peak levels, sample rate, processing times
- Displays autocorrelation peaks and harmonic detection
- Real-time waveform display

**Performance Profiler**: Measures latency throughout the audio processing pipeline
- Tracks audio processing, pitch detection, autocorrelation, and display update times
- Monitors frame rates and identifies performance bottlenecks
- Automatic performance analysis and recommendations
- Export performance data for analysis

**Test Tone Generator**: Calibration and accuracy validation
- Play pure tones at specific frequencies
- Guitar string frequency presets
- Frequency sweep testing (70-400Hz guitar range)
- Automated accuracy test sequence

**Console Debug Commands**:
- `tunerDebug.showPerformanceStats()` - Performance metrics
- `tunerDebug.analyzePerformance()` - Performance analysis
- `tunerDebug.showDebugOverlay()` - Show debug overlay
- `tunerDebug.playTestTone(freq, duration)` - Test tones
- `tunerDebug.runAccuracyTest()` - Accuracy validation
- `tunerDebug.sweepFrequencies()` - Frequency sweep test

**See [DEBUG-GUIDE.md](DEBUG-GUIDE.md) for comprehensive testing and troubleshooting workflows.**