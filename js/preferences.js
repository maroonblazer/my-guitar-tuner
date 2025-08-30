const Preferences = {
    defaults: {
        theme: 'light',
        selectedTuning: 'standard',
        lastDevice: null,
        confidenceThreshold: 0.3,
        updateRate: 15,
        showFrequency: true,
        showCents: true,
        autoDetectString: true,
        smoothAnimation: true,
        volume: 1.0
    },

    current: {},

    load: function() {
        try {
            const saved = localStorage.getItem('tunerPreferences');
            if (saved) {
                this.current = { ...this.defaults, ...JSON.parse(saved) };
            } else {
                this.current = { ...this.defaults };
            }
            
            this.detectSystemTheme();
            console.log('Preferences loaded:', this.current);
            return this.current;
        } catch (error) {
            console.error('Failed to load preferences:', error);
            this.current = { ...this.defaults };
            return this.current;
        }
    },

    save: function() {
        try {
            localStorage.setItem('tunerPreferences', JSON.stringify(this.current));
            console.log('Preferences saved');
            return true;
        } catch (error) {
            console.error('Failed to save preferences:', error);
            return false;
        }
    },

    get: function(key) {
        return this.current[key] !== undefined ? this.current[key] : this.defaults[key];
    },

    set: function(key, value) {
        if (this.defaults.hasOwnProperty(key)) {
            this.current[key] = value;
            this.save();
            this.notifyChange(key, value);
            return true;
        }
        console.warn('Unknown preference key:', key);
        return false;
    },

    reset: function() {
        this.current = { ...this.defaults };
        this.save();
        this.notifyChange('reset', null);
        console.log('Preferences reset to defaults');
    },

    detectSystemTheme: function() {
        if (!this.current.theme || this.current.theme === 'system') {
            const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
            this.current.theme = prefersDark ? 'dark' : 'light';
        }
    },

    toggleTheme: function() {
        const newTheme = this.current.theme === 'light' ? 'dark' : 'light';
        this.set('theme', newTheme);
        return newTheme;
    },

    applyTheme: function() {
        const theme = this.get('theme');
        document.body.className = theme === 'dark' ? 'dark-theme' : '';
        
        const themeToggle = document.getElementById('themeToggle');
        if (themeToggle) {
            themeToggle.textContent = theme === 'dark' ? '☀️' : '🌙';
        }
        
        console.log('Applied theme:', theme);
    },

    export: function() {
        try {
            const exportData = {
                preferences: this.current,
                customTunings: JSON.parse(localStorage.getItem('customTunings')) || {},
                timestamp: new Date().toISOString(),
                version: '1.0'
            };
            
            const dataStr = JSON.stringify(exportData, null, 2);
            const dataBlob = new Blob([dataStr], { type: 'application/json' });
            
            const link = document.createElement('a');
            link.href = URL.createObjectURL(dataBlob);
            link.download = `guitar-tuner-settings-${new Date().toISOString().split('T')[0]}.json`;
            link.click();
            
            console.log('Settings exported');
            return true;
        } catch (error) {
            console.error('Failed to export settings:', error);
            return false;
        }
    },

    import: function(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (e) => {
                try {
                    const importData = JSON.parse(e.target.result);
                    
                    if (importData.preferences) {
                        this.current = { ...this.defaults, ...importData.preferences };
                        this.save();
                    }
                    
                    if (importData.customTunings) {
                        localStorage.setItem('customTunings', JSON.stringify(importData.customTunings));
                        if (window.Tunings) {
                            window.Tunings.loadCustomTunings();
                        }
                    }
                    
                    console.log('Settings imported successfully');
                    resolve(true);
                } catch (error) {
                    console.error('Failed to import settings:', error);
                    reject(error);
                }
            };
            reader.readAsText(file);
        });
    },

    validatePreferences: function(prefs) {
        const valid = {};
        
        Object.keys(this.defaults).forEach(key => {
            if (prefs.hasOwnProperty(key)) {
                const defaultValue = this.defaults[key];
                const value = prefs[key];
                
                if (typeof value === typeof defaultValue) {
                    if (key === 'theme' && !['light', 'dark', 'system'].includes(value)) {
                        valid[key] = this.defaults[key];
                    } else if (key === 'confidenceThreshold' && (value < 0 || value > 1)) {
                        valid[key] = this.defaults[key];
                    } else if (key === 'updateRate' && (value < 1 || value > 60)) {
                        valid[key] = this.defaults[key];
                    } else if (key === 'volume' && (value < 0 || value > 1)) {
                        valid[key] = this.defaults[key];
                    } else {
                        valid[key] = value;
                    }
                } else {
                    valid[key] = this.defaults[key];
                }
            } else {
                valid[key] = this.defaults[key];
            }
        });
        
        return valid;
    },

    notifyChange: function(key, value) {
        if (typeof window !== 'undefined' && window.app) {
            window.app.onPreferenceChanged(key, value);
        }
        
        const event = new CustomEvent('preferenceChanged', {
            detail: { key, value }
        });
        document.dispatchEvent(event);
    },

    setupSystemThemeListener: function() {
        if (window.matchMedia) {
            const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
            mediaQuery.addEventListener('change', (e) => {
                if (this.get('theme') === 'system') {
                    this.detectSystemTheme();
                    this.applyTheme();
                }
            });
        }
    },

    getAll: function() {
        return { ...this.current };
    },

    hasCustomValue: function(key) {
        return this.current[key] !== this.defaults[key];
    },

    getCustomValues: function() {
        const custom = {};
        Object.keys(this.current).forEach(key => {
            if (this.hasCustomValue(key)) {
                custom[key] = this.current[key];
            }
        });
        return custom;
    }
};

document.addEventListener('DOMContentLoaded', () => {
    Preferences.load();
    Preferences.applyTheme();
    Preferences.setupSystemThemeListener();
});

if (typeof module !== 'undefined' && module.exports) {
    module.exports = Preferences;
}