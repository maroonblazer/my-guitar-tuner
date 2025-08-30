# Guitar Tuner Debug Tools

## Quick Access

### Visual Debug Interface
- **Debug Overlay**: Click "Debug Info" button or press `Ctrl+D`
- Shows real-time audio levels, pitch detection metrics, and waveform
- Displays autocorrelation analysis and harmonic detection status

### Console Commands (F12 → Console)
```javascript
// Performance monitoring
tunerDebug.showPerformanceStats()     // Show current metrics
tunerDebug.analyzePerformance()       // Analyze issues
tunerDebug.startPerformanceMonitoring() // Continuous monitoring

// Testing and calibration  
tunerDebug.runAccuracyTest()          // Test all guitar strings
tunerDebug.playTestTone(440, 3000)    // Play 440Hz for 3 seconds
tunerDebug.sweepFrequencies()         // Test 70-400Hz range

// Debug interface
tunerDebug.showDebugOverlay()         // Show debug panel
tunerDebug.getAppStats()              // Get app statistics
```

## Common Debugging Workflows

### 1. Quick Health Check
```javascript
tunerDebug.showDebugOverlay()         // Enable debug overlay
tunerDebug.showPerformanceStats()     // Check performance
tunerDebug.playTestTone(440, 3000)    // Test with A440
```

### 2. Troubleshoot Pitch Detection
```javascript
tunerDebug.runAccuracyTest()          // Test all guitar strings
// Watch debug overlay for harmonic detection issues
// Check if frequencies match expected values
```

### 3. Performance Issues
```javascript
tunerDebug.analyzePerformance()       // Get analysis
// Look for latency > 100ms, frame rate < 30fps
// Check for processing spikes
```

### 4. Audio Input Problems
- Open debug overlay (Ctrl+D)
- Check Audio Levels section:
  - RMS should be > 0.000001 when playing
  - Peak should respond to string plucks  
  - Sample Rate should be 48000 Hz

## Key Metrics to Monitor

| Metric | Good | Warning | Problem |
|--------|------|---------|---------|
| Total Latency | < 100ms | 100-150ms | > 150ms |
| Frame Rate | > 45fps | 30-45fps | < 30fps |
| Pitch Detection | < 10ms | 10-20ms | > 20ms |
| RMS Level | > 0.001 | 0.0001-0.001 | < 0.0001 |

## Export Data for Analysis
```javascript
tunerDebug.exportPerformanceData()    // Download performance JSON
```

## Reset Everything
```javascript
tunerDebug.resetPerformanceData()     // Clear metrics
// Then reload page
```

For detailed troubleshooting steps, see [DEBUG-GUIDE.md](DEBUG-GUIDE.md).