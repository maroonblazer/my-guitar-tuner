# Guitar Tuner Debug Guide

This guide explains how to systematically debug and test the guitar tuner using the built-in debugging tools.

## Quick Start Debugging

### 1. Enable Debug Overlay
```javascript
// In browser console
tunerDebug.showDebugOverlay()
// OR click "Debug Info" button
// OR press Ctrl+D
```

### 2. Check Performance
```javascript
tunerDebug.showPerformanceStats()
tunerDebug.analyzePerformance()
```

### 3. Test Pitch Detection
```javascript
tunerDebug.runAccuracyTest()
```

## Systematic Debugging Workflow

### Phase 1: Audio Input Validation

**Check if audio is being received:**
1. Open debug overlay (Ctrl+D or "Debug Info" button)
2. Look at "Audio Levels" section:
   - **RMS**: Should be > 0.000001 when playing guitar
   - **Peak**: Should show signal peaks when strings are plucked
   - **Sample Rate**: Should be 44100 Hz (default, auto-detects interface)

**If no signal detected:**
```javascript
// Check available devices
navigator.mediaDevices.enumerateDevices().then(devices => {
    console.log('Audio devices:', devices.filter(d => d.kind === 'audioinput'));
});

// Check current device selection
console.log('Current device:', window.app.audioInput.getCurrentDevice());
```

**Audio signal troubleshooting:**
- **Very low RMS (< 0.000001)**: Check guitar volume, interface gain
- **No peaks**: Check cable connections, interface input selection
- **Wrong sample rate**: Check interface settings, try restarting browser

### Phase 2: Pitch Detection Analysis

**Test with known frequencies:**
```javascript
// Play A4 reference tone (should detect 440Hz)
tunerDebug.playTestTone(440, 5000)

// Play guitar string frequencies
tunerDebug.playTestTone(82.407, 3000)  // Low E
tunerDebug.playTestTone(110.000, 3000) // A string
tunerDebug.playTestTone(146.832, 3000) // D string
```

**Monitor autocorrelation performance:**
1. Watch "Autocorrelation" section in debug overlay
2. **Best Offset**: Should correspond to frequency (44100/frequency)
3. **Max Correlation**: Higher values = better detection confidence
4. **Harmonic Detected**: Shows if harmonic correction is applied

**Common autocorrelation issues:**
- **Low correlation (< 0.03)**: Weak signal, increase gain or play louder
- **Wrong offset**: Check for octave errors, harmonic confusion
- **Multiple peaks**: Normal for guitar, but may cause instability

### Phase 3: Harmonic Detection Issues

**Test harmonic detection:**
```javascript
// Generate harmonics of Low E (82.4Hz)
tunerDebug.playTestTone(164.8, 3000)  // 2nd harmonic
tunerDebug.playTestTone(247.2, 3000)  // 3rd harmonic
tunerDebug.playTestTone(329.6, 3000)  // 4th harmonic
```

**Expected behavior:**
- Should detect fundamental frequency (82.4Hz) for all harmonics
- Debug overlay should show "2x harmonic", "3x harmonic", etc.
- If showing "Fundamental" for harmonics, harmonic detection failed

**Harmonic troubleshooting:**
```javascript
// Disable harmonic detection for testing
window.app.pitchDetector.useHarmonicDetection = false

// Re-enable
window.app.pitchDetector.useHarmonicDetection = true
```

### Phase 4: Performance Analysis

**Check latency:**
```javascript
// Start continuous monitoring
tunerDebug.startPerformanceMonitoring(5000) // Every 5 seconds

// Play guitar and check metrics after 30 seconds
tunerDebug.analyzePerformance()

// Stop monitoring
tunerDebug.stopPerformanceMonitoring()
```

**Performance targets:**
- **Total Latency**: < 100ms (target), < 150ms (acceptable)
- **Pitch Detection**: < 10ms average
- **Audio Processing**: < 5ms average
- **Frame Rate**: > 30 fps

**Performance issues:**
- **High latency (>150ms)**: Check buffer sizes, reduce processing load
- **Low frame rate (<30fps)**: Optimize display rendering
- **Processing spikes**: Look for garbage collection, CPU throttling

## Specific Problem Debugging

### Problem: "Tuner jumps between notes rapidly"

**Debug steps:**
1. Check note stability in console:
```javascript
// Enable detailed note switching logs
window.app.minNoteHoldTime = 200  // Reduce to see rapid switching
// Play a note and watch console logs
```

2. Adjust stability settings:
```javascript
// Increase stability requirements
window.app.minNoteHoldTime = 1200        // Hold longer
window.app.minConfirmationsForChange = 3  // More confirmations
window.app.maxReadingsBuffer = 8          // Larger stability buffer
```

### Problem: "Wrong note detected (octave errors)"

**Debug steps:**
1. Test with pure tones:
```javascript
tunerDebug.runAccuracyTest()
// Check if pure tones are detected correctly
```

2. Check harmonic detection:
```javascript
// Play Low E string and check debug overlay
// Should show "Fundamental" for open string
// May show "2x harmonic" for 12th fret harmonic
```

3. Test frequency range:
```javascript
tunerDebug.sweepFrequencies(70, 400, 10000)
// Watch for frequency ranges that fail
```

### Problem: "Tuner not responsive to quiet playing"

**Debug steps:**
1. Check signal levels:
```javascript
// Watch RMS levels in debug overlay while playing softly
// RMS should be > 0.000001 for detection
```

2. Adjust sensitivity:
```javascript
// Reduce confidence threshold temporarily
window.app.pitchDetector.confidenceThreshold = 0.01  // More sensitive
// Default is 0.03
```

3. Check silence detection:
```javascript
// Test silence threshold
window.app.pitchDetector.detectSilence(audioBuffer, 0.0000001) // Lower threshold
```

### Problem: "Inaccurate tuning readings"

**Calibration test:**
```javascript
// Test against known frequencies
const testFreqs = [82.407, 110.0, 146.832, 195.998, 246.942, 329.628];
testFreqs.forEach(freq => {
    console.log(`Testing ${freq}Hz:`);
    tunerDebug.playTestTone(freq, 3000);
    // Wait and check if detected frequency matches
});
```

**Verify A440 reference:**
```javascript
tunerDebug.playTestTone(440, 5000)
// Should detect exactly 440.00Hz and A4
```

## Advanced Testing Scenarios

### Test Multiple Strings Ringing
```javascript
// Play chord to test harmonic interaction
const chord = [82.407, 110.0, 146.832]; // E-A-D
tunerDebug.testToneGenerator.playChord(chord, 5000);
```

### Test Frequency Accuracy Across Range
```javascript
// Test every semitone in guitar range
for (let i = 0; i < 25; i++) {
    const freq = 82.407 * Math.pow(2, i/12);
    console.log(`Testing ${freq.toFixed(1)}Hz`);
    tunerDebug.playTestTone(freq, 2000);
    // Wait for detection and log results
}
```

### Performance Under Load
```javascript
// Start monitoring
tunerDebug.startPerformanceMonitoring(1000)

// Simulate rapid note changes
const freqs = [82.407, 110.0, 146.832, 195.998, 246.942, 329.628];
let i = 0;
const interval = setInterval(() => {
    tunerDebug.playTestTone(freqs[i % freqs.length], 500);
    i++;
    if (i > 30) clearInterval(interval); // Stop after 30 changes
}, 600);
```

## Data Export and Analysis

### Export Performance Data
```javascript
// Export comprehensive performance data
const data = tunerDebug.exportPerformanceData()
// Downloads JSON file with detailed metrics
```

### Export Debug Session
```javascript
// Get current app state
const state = tunerDebug.getAppStats()
console.log('App statistics:', state)
```

## Console Monitoring Commands

```javascript
// Real-time monitoring in console
tunerDebug.startPerformanceMonitoring(5000)  // Log every 5 seconds

// Watch audio levels
setInterval(() => {
    if (window.debugOverlay) {
        const rms = parseFloat(document.getElementById('debugRMS').textContent);
        console.log(`RMS: ${rms}`);
    }
}, 1000);

// Monitor note detection
window.app.logDetection = (pitchData) => {
    console.log(`Note: ${pitchData.note}${pitchData.octave}, Freq: ${pitchData.frequency.toFixed(1)}Hz, Confidence: ${(pitchData.confidence * 100).toFixed(0)}%`);
}
```

## Troubleshooting Checklist

### ✅ Audio Input Issues
- [ ] Spark 2 USB Audio device detected in debug overlay
- [ ] Sample rate shows 44100 Hz
- [ ] RMS levels > 0.000001 when playing
- [ ] Peak levels respond to string plucks

### ✅ Pitch Detection Issues  
- [ ] Pure tones (440Hz) detect accurately
- [ ] Guitar strings detect within ±1 cent
- [ ] Harmonics correctly identify fundamentals
- [ ] No rapid note switching on sustained notes

### ✅ Performance Issues
- [ ] Total latency < 100ms
- [ ] Frame rate > 30fps
- [ ] No processing spikes > 50ms
- [ ] Autocorrelation < 10ms average

### ✅ Display Issues
- [ ] Needle responds smoothly to pitch changes
- [ ] Note names update without flickering
- [ ] Frequency display matches pitch detection
- [ ] Cents calculation accurate (±50 range)

## Getting Help

If issues persist after following this guide:

1. **Export debug data:**
   ```javascript
   tunerDebug.exportPerformanceData()
   ```

2. **Check browser console** for error messages

3. **Test in different browser** (Chrome vs Firefox)

4. **Verify hardware setup:**
   - Spark 2 USB Audio interface connected
   - Guitar signal reaching interface
   - Interface sample rate set to 48kHz

5. **Reset to defaults:**
   ```javascript
   // Reset all debug settings
   tunerDebug.resetPerformanceData()
   window.location.reload()
   ```