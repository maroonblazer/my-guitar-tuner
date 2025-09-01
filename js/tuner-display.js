class TunerDisplay {
    constructor() {
        this.canvas = null;
        this.ctx = null;
        this.width = 0;
        this.height = 0;
        this.centerX = 0;
        this.centerY = 0;
        this.radius = 0;
        
        this.currentAngle = 0;
        this.targetAngle = 0;
        this.isAnimating = false;
        this.lastUpdate = 0;
        
        this.theme = 'light';
        this.colors = this.getThemeColors('light');
        
        this.elements = {
            noteName: null,
            currentFreq: null,
            targetFreq: null,
            tuningStatus: null,
            confidenceFill: null
        };
    }

    initialize() {
        this.canvas = document.getElementById('needleMeter');
        if (!this.canvas) {
            console.error('Canvas element not found');
            return false;
        }

        this.ctx = this.canvas.getContext('2d');
        this.setupCanvas();
        
        this.elements = {
            noteName: document.getElementById('noteName'),
            currentFreq: document.getElementById('currentFreq'),
            targetFreq: document.getElementById('targetFreq'),
            tuningStatus: document.getElementById('tuningStatus'),
            confidenceFill: document.getElementById('confidenceFill')
        };

        this.startAnimation();
        return true;
    }

    setupCanvas() {
        const container = this.canvas.parentElement;
        const rect = container.getBoundingClientRect();
        
        const dpr = window.devicePixelRatio || 1;
        const displayWidth = Math.min(rect.width, 400);
        const displayHeight = Math.min(rect.height, 300);
        
        this.canvas.width = displayWidth * dpr;
        this.canvas.height = displayHeight * dpr;
        this.canvas.style.width = displayWidth + 'px';
        this.canvas.style.height = displayHeight + 'px';
        
        this.ctx.scale(dpr, dpr);
        
        this.width = displayWidth;
        this.height = displayHeight;
        this.centerX = this.width / 2;
        this.centerY = this.height * 0.75;
        this.radius = Math.min(this.width, this.height) * 0.35;
        
    }

    getThemeColors(theme) {
        if (theme === 'dark') {
            return {
                background: '#1f2937',
                text: '#f3f4f6',
                scale: '#6b7280',
                needle: '#ef4444',
                needlePivot: '#374151',
                inTune: '#22c55e',
                close: '#eab308',
                outOfTune: '#ef4444'
            };
        } else {
            return {
                background: '#ffffff',
                text: '#111827',
                scale: '#9ca3af',
                needle: '#dc2626',
                needlePivot: '#d1d5db',
                inTune: '#16a34a',
                close: '#ca8a04',
                outOfTune: '#dc2626'
            };
        }
    }

    updateTheme(theme) {
        this.theme = theme;
        this.colors = this.getThemeColors(theme);
    }

    update(pitchData) {
        if (!pitchData) return;
        this.lastConfidence = pitchData.confidence || 0;

        // Use configurable display threshold if available
        let displayThreshold = 0.03;
        try {
            if (window.Preferences && typeof window.Preferences.get === 'function') {
                displayThreshold = window.Preferences.get('detectorDisplayThreshold') ?? displayThreshold;
            }
        } catch (_) {}

        if (pitchData.frequency > 0 && this.lastConfidence > displayThreshold) {
            this.updateDisplay(pitchData);
            this.updateNeedle(pitchData.cents || 0);
        } else {
            this.showNoSignal();
        }

        this.updateConfidence(pitchData.confidence || 0);
    }

    updateDisplay(pitchData) {
        if (this.elements.noteName) {
            const noteName = pitchData.note && pitchData.octave !== undefined 
                ? `${pitchData.note}${pitchData.octave}` 
                : '--';
            this.elements.noteName.textContent = noteName;
        }

        if (this.elements.currentFreq) {
            this.elements.currentFreq.textContent = Utils.formatFrequency(pitchData.frequency);
        }

        if (this.elements.targetFreq) {
            this.elements.targetFreq.textContent = pitchData.targetFrequency 
                ? Utils.formatFrequency(pitchData.targetFrequency) 
                : '--';
        }

        if (this.elements.tuningStatus) {
            this.elements.tuningStatus.textContent = Utils.getTuningStatusText(
                pitchData.cents || 0, 
                pitchData.confidence || 0
            );
            this.elements.tuningStatus.style.color = Utils.getColorForCents(
                pitchData.cents || 0, 
                this.theme
            );
        }
    }

    showNoSignal() {
        if (this.elements.noteName) this.elements.noteName.textContent = '--';
        if (this.elements.currentFreq) this.elements.currentFreq.textContent = '0.00';
        if (this.elements.targetFreq) this.elements.targetFreq.textContent = '--';
        if (this.elements.tuningStatus) {
            this.elements.tuningStatus.textContent = 'No signal detected';
            this.elements.tuningStatus.style.color = this.colors.text;
        }
        
        this.updateNeedle(0);
    }

    updateNeedle(cents) {
        cents = Utils.clamp(cents, -50, 50);
        this.targetAngle = (cents / 50) * (Math.PI / 4);
    }

    updateConfidence(confidence) {
        if (this.elements.confidenceFill) {
            const percentage = Math.round(confidence * 100);
            this.elements.confidenceFill.style.width = percentage + '%';
            
            let color;
            if (confidence > 0.8) color = this.colors.inTune;
            else if (confidence > 0.5) color = this.colors.close;
            else color = this.colors.outOfTune;
            
            this.elements.confidenceFill.style.backgroundColor = color;
        }
    }

    render() {
        this.ctx.clearRect(0, 0, this.width, this.height);
        
        this.drawScale();
        this.drawNeedle();
        this.drawPivot();
    }

    drawScale() {
        const startAngle = -Math.PI * 3/4;
        const endAngle = Math.PI * 3/4;
        
        this.ctx.strokeStyle = this.colors.scale;
        this.ctx.lineWidth = 2;
        this.ctx.beginPath();
        this.ctx.arc(this.centerX, this.centerY, this.radius, startAngle, endAngle);
        this.ctx.stroke();
        
        this.ctx.fillStyle = this.colors.text;
        this.ctx.font = '12px sans-serif';
        this.ctx.textAlign = 'center';
        
        const marks = [-50, -25, 0, 25, 50];
        marks.forEach(cents => {
            const angle = (cents / 50) * (Math.PI / 4) - Math.PI / 2;
            const x = this.centerX + Math.cos(angle) * (this.radius - 10);
            const y = this.centerY + Math.sin(angle) * (this.radius - 10);
            
            this.ctx.beginPath();
            this.ctx.arc(x, y, 2, 0, Math.PI * 2);
            this.ctx.fill();
            
            if (cents === 0) {
                const textX = this.centerX + Math.cos(angle) * (this.radius + 15);
                const textY = this.centerY + Math.sin(angle) * (this.radius + 15);
                this.ctx.fillText('0', textX, textY + 4);
            }
        });
    }

    drawNeedle() {
        const diff = this.targetAngle - this.currentAngle;
        // Snappier easing when confidence is higher
        const conf = this.lastConfidence || 0;
        const factor = conf > 0.8 ? 0.28 : (conf > 0.5 ? 0.22 : 0.18);
        this.currentAngle += diff * factor;
        
        this.ctx.save();
        this.ctx.translate(this.centerX, this.centerY);
        this.ctx.rotate(this.currentAngle);
        
        const absCents = Math.abs(this.currentAngle * 50 / (Math.PI / 4));
        let needleColor;
        if (absCents <= 2) needleColor = this.colors.inTune;
        else if (absCents <= 5) needleColor = this.colors.close;
        else needleColor = this.colors.outOfTune;
        
        this.ctx.strokeStyle = needleColor;
        this.ctx.lineWidth = 3;
        this.ctx.beginPath();
        this.ctx.moveTo(0, 0);
        this.ctx.lineTo(0, -this.radius * 0.8);
        this.ctx.stroke();
        
        this.ctx.restore();
    }

    drawPivot() {
        this.ctx.fillStyle = this.colors.needlePivot;
        this.ctx.beginPath();
        this.ctx.arc(this.centerX, this.centerY, 6, 0, Math.PI * 2);
        this.ctx.fill();
        
        this.ctx.fillStyle = this.colors.needle;
        this.ctx.beginPath();
        this.ctx.arc(this.centerX, this.centerY, 3, 0, Math.PI * 2);
        this.ctx.fill();
    }

    startAnimation() {
        if (this.isAnimating) return;
        
        this.isAnimating = true;
        const animate = () => {
            this.render();
            if (this.isAnimating) {
                requestAnimationFrame(animate);
            }
        };
        animate();
    }

    stopAnimation() {
        this.isAnimating = false;
    }

    resize() {
        this.setupCanvas();
    }

    reset() {
        this.currentAngle = 0;
        this.targetAngle = 0;
        this.showNoSignal();
        this.updateConfidence(0);
    }
}

window.addEventListener('resize', Utils.debounce(() => {
    if (window.tunerDisplay) {
        window.tunerDisplay.resize();
    }
}, 250));
