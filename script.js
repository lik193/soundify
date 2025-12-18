/**
 * SOUNDIFY — Iterative Sound Design
 * A comprehensive audio effects processor using the Web Audio API
 */

class Soundify {
    constructor() {
        // Audio Context & Nodes
        this.audioContext = null;
        this.audioBuffer = null;
        this.sourceNode = null;
        this.masterGain = null;
        
        // Effect states
        this.effects = {
            distortion: { enabled: false, amount: 50, tone: 50, type: 'soft' },
            bitcrusher: { enabled: false, bitDepth: 16, sampleReduction: 1 },
            filter: { enabled: false, frequency: 1000, resonance: 1, type: 'lowpass' },
            delay: { enabled: false, time: 250, feedback: 30, mix: 50, pingPong: false },
            reverb: { enabled: false, decay: 2, mix: 30, type: 'room' },
            chorus: { enabled: false, rate: 1.5, depth: 50, mix: 50 },
            phaser: { enabled: false, rate: 0.5, depth: 70, feedback: 50 },
            flanger: { enabled: false, rate: 0.3, depth: 80, feedback: 60 },
            tremolo: { enabled: false, rate: 5, depth: 50, wave: 'sine' },
            ringmod: { enabled: false, frequency: 440, mix: 50 },
            compressor: { enabled: false, threshold: -24, ratio: 4, attack: 10, release: 250 },
            lofi: { enabled: false, amount: 50, noise: 20, style: 'tape' },
            pitch: { enabled: false, semitones: 0, cents: 0 },
            noteSelect: { enabled: false, note: 'C', octave: 0, semitones: 0, preserveLength: true },
            granular: { enabled: false, grainSize: 100, density: 10, scatter: 30 },
            reverse: { enabled: false },
            stereo: { enabled: false, width: 100 },
            eq: { 
                enabled: false, 
                subBass: 0, bass: 0, lowMid: 0, mid: 0, highMid: 0, treble: 0, air: 0 
            },
            bassEnhancer: { enabled: false, amount: 50, frequency: 80, subHarmonic: 30, punch: false },
            timeStretch: { 
                enabled: false, 
                ratio: 1, 
                grainSize: 60, 
                smooth: 70, 
                mode: 'normal',
                preservePitch: true,
                loop: false
            },
            percussion: {
                enabled: false,
                preset: 'kick',
                attack: 80,
                decay: 100,
                punch: 60,
                tone: 50,
                noise: 0,
                pitch: 0,
                pitchEnv: false,
                saturate: false
            }
        };
        
        // Effect nodes
        this.effectNodes = {};
        this.eqFilters = {};
        
        // All active audio nodes (for cleanup)
        this.activeNodes = [];
        
        // Playback state
        this.isPlaying = false;
        this.isLooping = false;
        this.startTime = 0;
        this.pauseTime = 0;
        
        // Stretched buffer cache
        this.stretchedBuffer = null;
        
        // Processed buffer for preview
        this.processedBuffer = null;
        
        // Trim state (0-1 range)
        this.trimStart = 0;
        this.trimEnd = 1;
        this.isDraggingTrim = false;
        this.activeTrimHandle = null;
        
        // UI elements
        this.waveformCanvas = document.getElementById('waveformCanvas');
        this.waveformCtx = this.waveformCanvas.getContext('2d');
        this.processedWaveformCanvas = document.getElementById('processedWaveformCanvas');
        this.processedWaveformCtx = this.processedWaveformCanvas ? this.processedWaveformCanvas.getContext('2d') : null;
        this.eqCanvas = document.getElementById('eqCanvas');
        this.eqCtx = this.eqCanvas ? this.eqCanvas.getContext('2d') : null;
        
        // Initialize
        this.init();
    }
    
    async init() {
        this.setupEventListeners();
        this.setupKnobs();
        this.setupEQ();
        this.setupTimeStretch();
        this.setupTrimHandles();
        this.resizeCanvas();
        this.drawEmptyWaveform();
        this.drawEmptyProcessedWaveform();
        
        window.addEventListener('resize', () => {
            this.resizeCanvas();
            if (this.audioBuffer) {
                this.drawWaveform();
            } else {
                this.drawEmptyWaveform();
            }
            if (this.processedBuffer) {
                this.drawProcessedWaveform();
            }
            this.updateTrimVisuals();
            this.drawEQCurve();
        });
    }
    
    // ========================================
    // AUDIO CONTEXT & FILE HANDLING
    // ========================================
    
    initAudioContext() {
        if (!this.audioContext) {
            this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
        }
        if (this.audioContext.state === 'suspended') {
            this.audioContext.resume();
        }
    }
    
    async loadAudioFile(file) {
        this.initAudioContext();
        
        const arrayBuffer = await file.arrayBuffer();
        this.audioBuffer = await this.audioContext.decodeAudioData(arrayBuffer);
        
        // Clear stretched buffer cache
        this.stretchedBuffer = null;
        
        // Clear processed buffer
        this.processedBuffer = null;
        this.drawEmptyProcessedWaveform();
        const placeholder = document.getElementById('processedPlaceholder');
        if (placeholder) placeholder.style.display = 'block';
        
        // Reset trim
        this.resetTrim();
        
        // Update UI
        document.getElementById('fileName').textContent = file.name;
        document.getElementById('fileName').classList.add('loaded');
        document.getElementById('duration').textContent = this.formatTime(this.audioBuffer.duration);
        
        // Update signal indicator
        document.querySelector('.signal-text').textContent = 'Loaded';
        
        // Update time stretch display
        this.updateStretchDisplay();
        
        // Update trim info
        this.updateTrimInfo();
        
        this.drawWaveform();
    }
    
    // ========================================
    // WAVEFORM VISUALIZATION
    // ========================================
    
    resizeCanvas() {
        const dpr = window.devicePixelRatio || 1;
        
        // Original waveform canvas
        const waveformContainer = this.waveformCanvas.parentElement;
        this.waveformCanvas.width = waveformContainer.clientWidth * dpr;
        this.waveformCanvas.height = waveformContainer.clientHeight * dpr;
        this.waveformCanvas.style.width = waveformContainer.clientWidth + 'px';
        this.waveformCanvas.style.height = waveformContainer.clientHeight + 'px';
        this.waveformCtx.setTransform(1, 0, 0, 1, 0, 0);
        this.waveformCtx.scale(dpr, dpr);
        
        // Processed waveform canvas
        if (this.processedWaveformCanvas) {
            const processedContainer = this.processedWaveformCanvas.parentElement;
            this.processedWaveformCanvas.width = processedContainer.clientWidth * dpr;
            this.processedWaveformCanvas.height = processedContainer.clientHeight * dpr;
            this.processedWaveformCanvas.style.width = processedContainer.clientWidth + 'px';
            this.processedWaveformCanvas.style.height = processedContainer.clientHeight + 'px';
            this.processedWaveformCtx.setTransform(1, 0, 0, 1, 0, 0);
            this.processedWaveformCtx.scale(dpr, dpr);
        }
        
        // EQ canvas
        if (this.eqCanvas) {
            const eqContainer = this.eqCanvas.parentElement;
            this.eqCanvas.width = eqContainer.clientWidth * dpr;
            this.eqCanvas.height = eqContainer.clientHeight * dpr;
            this.eqCanvas.style.width = eqContainer.clientWidth + 'px';
            this.eqCanvas.style.height = eqContainer.clientHeight + 'px';
            this.eqCtx.setTransform(1, 0, 0, 1, 0, 0);
            this.eqCtx.scale(dpr, dpr);
        }
    }
    
    drawEmptyWaveform() {
        const width = this.waveformCanvas.clientWidth;
        const height = this.waveformCanvas.clientHeight;
        
        this.waveformCtx.clearRect(0, 0, width, height);
        
        // Draw center line
        this.waveformCtx.strokeStyle = 'rgba(0, 240, 255, 0.2)';
        this.waveformCtx.lineWidth = 1;
        this.waveformCtx.beginPath();
        this.waveformCtx.moveTo(0, height / 2);
        this.waveformCtx.lineTo(width, height / 2);
        this.waveformCtx.stroke();
        
        // Draw placeholder text
        this.waveformCtx.fillStyle = 'rgba(136, 136, 160, 0.5)';
        this.waveformCtx.font = '14px JetBrains Mono';
        this.waveformCtx.textAlign = 'center';
        this.waveformCtx.fillText('Upload an audio file to begin', width / 2, height / 2 + 5);
    }
    
    drawWaveform() {
        if (!this.audioBuffer) return;
        
        const width = this.waveformCanvas.clientWidth;
        const height = this.waveformCanvas.clientHeight;
        const data = this.audioBuffer.getChannelData(0);
        
        this.waveformCtx.clearRect(0, 0, width, height);
        
        // Create gradient
        const gradient = this.waveformCtx.createLinearGradient(0, 0, width, 0);
        gradient.addColorStop(0, '#00f0ff');
        gradient.addColorStop(0.5, '#7b2dff');
        gradient.addColorStop(1, '#ff00aa');
        
        // Draw waveform
        const step = Math.ceil(data.length / width);
        const amp = height / 2;
        
        this.waveformCtx.beginPath();
        this.waveformCtx.moveTo(0, amp);
        
        for (let i = 0; i < width; i++) {
            let min = 1.0;
            let max = -1.0;
            
            for (let j = 0; j < step; j++) {
                const datum = data[(i * step) + j];
                if (datum < min) min = datum;
                if (datum > max) max = datum;
            }
            
            this.waveformCtx.lineTo(i, (1 + min) * amp);
            this.waveformCtx.lineTo(i, (1 + max) * amp);
        }
        
        this.waveformCtx.strokeStyle = gradient;
        this.waveformCtx.lineWidth = 1;
        this.waveformCtx.stroke();
        
        // Draw center line
        this.waveformCtx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
        this.waveformCtx.beginPath();
        this.waveformCtx.moveTo(0, amp);
        this.waveformCtx.lineTo(width, amp);
        this.waveformCtx.stroke();
    }
    
    drawEmptyProcessedWaveform() {
        if (!this.processedWaveformCtx) return;
        
        const width = this.processedWaveformCanvas.clientWidth;
        const height = this.processedWaveformCanvas.clientHeight;
        
        this.processedWaveformCtx.clearRect(0, 0, width, height);
        
        // Draw center line
        this.processedWaveformCtx.strokeStyle = 'rgba(123, 45, 255, 0.2)';
        this.processedWaveformCtx.lineWidth = 1;
        this.processedWaveformCtx.beginPath();
        this.processedWaveformCtx.moveTo(0, height / 2);
        this.processedWaveformCtx.lineTo(width, height / 2);
        this.processedWaveformCtx.stroke();
    }
    
    drawProcessedWaveform() {
        if (!this.processedBuffer || !this.processedWaveformCtx) return;
        
        // Hide placeholder
        const placeholder = document.getElementById('processedPlaceholder');
        if (placeholder) placeholder.style.display = 'none';
        
        const width = this.processedWaveformCanvas.clientWidth;
        const height = this.processedWaveformCanvas.clientHeight;
        const data = this.processedBuffer.getChannelData(0);
        
        this.processedWaveformCtx.clearRect(0, 0, width, height);
        
        // Create gradient (different color for processed)
        const gradient = this.processedWaveformCtx.createLinearGradient(0, 0, width, 0);
        gradient.addColorStop(0, '#ff00aa');
        gradient.addColorStop(0.5, '#ff6b35');
        gradient.addColorStop(1, '#7b2dff');
        
        // Draw waveform
        const step = Math.ceil(data.length / width);
        const amp = height / 2;
        
        this.processedWaveformCtx.beginPath();
        this.processedWaveformCtx.moveTo(0, amp);
        
        for (let i = 0; i < width; i++) {
            let min = 1.0;
            let max = -1.0;
            
            for (let j = 0; j < step; j++) {
                const datum = data[(i * step) + j];
                if (datum !== undefined) {
                    if (datum < min) min = datum;
                    if (datum > max) max = datum;
                }
            }
            
            this.processedWaveformCtx.lineTo(i, (1 + min) * amp);
            this.processedWaveformCtx.lineTo(i, (1 + max) * amp);
        }
        
        this.processedWaveformCtx.strokeStyle = gradient;
        this.processedWaveformCtx.lineWidth = 1;
        this.processedWaveformCtx.stroke();
        
        // Draw center line
        this.processedWaveformCtx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
        this.processedWaveformCtx.beginPath();
        this.processedWaveformCtx.moveTo(0, amp);
        this.processedWaveformCtx.lineTo(width, amp);
        this.processedWaveformCtx.stroke();
    }
    
    // ========================================
    // TRIM HANDLES
    // ========================================
    
    setupTrimHandles() {
        // Get all trim handles
        const handles = [
            { el: document.getElementById('trimHandleStartOriginal'), type: 'start', container: 'originalWaveformContainer' },
            { el: document.getElementById('trimHandleEndOriginal'), type: 'end', container: 'originalWaveformContainer' },
            { el: document.getElementById('trimHandleStartProcessed'), type: 'start', container: 'processedWaveformContainer' },
            { el: document.getElementById('trimHandleEndProcessed'), type: 'end', container: 'processedWaveformContainer' }
        ];
        
        handles.forEach(handle => {
            if (!handle.el) return;
            
            handle.el.addEventListener('mousedown', (e) => {
                e.preventDefault();
                this.isDraggingTrim = true;
                this.activeTrimHandle = handle.type;
                handle.el.classList.add('dragging');
                document.body.style.cursor = 'ew-resize';
            });
        });
        
        document.addEventListener('mousemove', (e) => {
            if (!this.isDraggingTrim) return;
            
            // Get container bounds (use original as reference)
            const container = document.getElementById('originalWaveformContainer');
            if (!container) return;
            
            const rect = container.getBoundingClientRect();
            let percent = (e.clientX - rect.left) / rect.width;
            percent = Math.max(0, Math.min(1, percent));
            
            if (this.activeTrimHandle === 'start') {
                // Don't let start go past end
                this.trimStart = Math.min(percent, this.trimEnd - 0.01);
            } else if (this.activeTrimHandle === 'end') {
                // Don't let end go before start
                this.trimEnd = Math.max(percent, this.trimStart + 0.01);
            }
            
            this.updateTrimVisuals();
            this.updateTrimInfo();
        });
        
        document.addEventListener('mouseup', () => {
            if (this.isDraggingTrim) {
                this.isDraggingTrim = false;
                this.activeTrimHandle = null;
                document.body.style.cursor = '';
                
                // Remove dragging class from all handles
                document.querySelectorAll('.trim-handle').forEach(h => {
                    h.classList.remove('dragging');
                });
            }
        });
        
        // Render preview button
        const renderBtn = document.getElementById('renderPreviewBtn');
        if (renderBtn) {
            renderBtn.addEventListener('click', () => this.renderPreview());
        }
        
        // Reset trim button
        const resetBtn = document.getElementById('resetTrimBtn');
        if (resetBtn) {
            resetBtn.addEventListener('click', () => this.resetTrim());
        }
    }
    
    updateTrimVisuals() {
        // Update all handle positions and shaded regions
        const containers = ['Original', 'Processed'];
        
        containers.forEach(suffix => {
            const container = document.getElementById(`${suffix.toLowerCase()}WaveformContainer`);
            if (!container) return;
            
            const width = container.clientWidth;
            
            // Start handle and region
            const startHandle = document.getElementById(`trimHandleStart${suffix}`);
            const startRegion = document.getElementById(`trimRegionStart${suffix}`);
            if (startHandle && startRegion) {
                const startPos = this.trimStart * width;
                startHandle.style.left = `${startPos}px`;
                startRegion.style.width = `${startPos}px`;
            }
            
            // End handle and region
            const endHandle = document.getElementById(`trimHandleEnd${suffix}`);
            const endRegion = document.getElementById(`trimRegionEnd${suffix}`);
            if (endHandle && endRegion) {
                const endPos = (1 - this.trimEnd) * width;
                endHandle.style.right = `${endPos}px`;
                endRegion.style.width = `${endPos}px`;
            }
        });
    }
    
    updateTrimInfo() {
        if (!this.audioBuffer) return;
        
        const totalDuration = this.audioBuffer.duration;
        const startTime = this.trimStart * totalDuration;
        const endTime = this.trimEnd * totalDuration;
        const selectedDuration = endTime - startTime;
        
        // Update trim time displays
        const trimStartEl = document.getElementById('trimStart');
        const trimEndEl = document.getElementById('trimEnd');
        if (trimStartEl) trimStartEl.textContent = this.formatTime(startTime);
        if (trimEndEl) trimEndEl.textContent = this.formatTime(endTime);
        
        // Update trim info
        const trimDuration = document.getElementById('trimDuration');
        if (trimDuration) {
            if (this.trimStart === 0 && this.trimEnd === 1) {
                trimDuration.textContent = `Full duration (${this.formatTime(totalDuration)})`;
            } else {
                trimDuration.textContent = `${this.formatTime(startTime)} → ${this.formatTime(endTime)} (${this.formatTime(selectedDuration)})`;
            }
        }
    }
    
    resetTrim() {
        this.trimStart = 0;
        this.trimEnd = 1;
        this.updateTrimVisuals();
        this.updateTrimInfo();
    }
    
    async renderPreview() {
        if (!this.audioBuffer) {
            alert('Please upload an audio file first.');
            return;
        }
        
        const renderBtn = document.getElementById('renderPreviewBtn');
        if (renderBtn) {
            renderBtn.disabled = true;
            renderBtn.classList.add('rendering');
            renderBtn.querySelector('span').textContent = 'Rendering...';
        }
        
        try {
            this.initAudioContext();
            
            // Get potentially stretched buffer first
            let sourceBuffer = this.audioBuffer;
            
            if (this.effects.timeStretch.enabled && this.effects.timeStretch.ratio !== 1) {
                sourceBuffer = await this.createStretchedBuffer();
            }
            
            // Handle reverse
            if (this.effects.reverse.enabled) {
                const reversedBuffer = this.audioContext.createBuffer(
                    sourceBuffer.numberOfChannels,
                    sourceBuffer.length,
                    sourceBuffer.sampleRate
                );
                
                for (let channel = 0; channel < sourceBuffer.numberOfChannels; channel++) {
                    const sourceData = sourceBuffer.getChannelData(channel);
                    const destData = reversedBuffer.getChannelData(channel);
                    for (let i = 0; i < sourceData.length; i++) {
                        destData[i] = sourceData[sourceData.length - 1 - i];
                    }
                }
                
                sourceBuffer = reversedBuffer;
            }
            
            // Handle pitch shifting with length preservation
            let pitchSemitonesRender = 0;
            if (this.effects.noteSelect.enabled && this.effects.noteSelect.preserveLength) {
                pitchSemitonesRender += this.effects.noteSelect.semitones;
                if (this.effects.pitch.enabled) {
                    pitchSemitonesRender += this.effects.pitch.semitones + (this.effects.pitch.cents / 100);
                }
            }
            
            if (pitchSemitonesRender !== 0 && this.effects.noteSelect.enabled && this.effects.noteSelect.preserveLength) {
                sourceBuffer = await this.createPitchShiftedBuffer(sourceBuffer, pitchSemitonesRender);
            }
            
            // Create offline context for rendering
            const offlineCtx = new OfflineAudioContext(
                sourceBuffer.numberOfChannels,
                sourceBuffer.length,
                sourceBuffer.sampleRate
            );
            
            // Save current context and swap to offline
            const originalCtx = this.audioContext;
            this.audioContext = offlineCtx;
            
            // Create source
            this.sourceNode = offlineCtx.createBufferSource();
            this.sourceNode.buffer = sourceBuffer;
            
            // Handle pitch effects via playback rate (if not using preserve length)
            const didGranularPitchShiftRender = this.effects.noteSelect.enabled && this.effects.noteSelect.preserveLength;
            
            if (!didGranularPitchShiftRender) {
                let totalSemitones = 0;
                if (this.effects.pitch.enabled) {
                    totalSemitones += this.effects.pitch.semitones + (this.effects.pitch.cents / 100);
                }
                if (this.effects.noteSelect.enabled) {
                    totalSemitones += this.effects.noteSelect.semitones;
                }
                if (totalSemitones !== 0) {
                    this.sourceNode.playbackRate.value = Math.pow(2, totalSemitones / 12);
                }
            } else {
                // Apply pitch ratio for granular shifted buffer
                const pitchRatio = Math.pow(2, pitchSemitonesRender / 12);
                this.sourceNode.playbackRate.value = pitchRatio;
            }
            
            // Create effect chain
            this.createEffectChain();
            
            // Start and render
            this.sourceNode.start(0);
            this.processedBuffer = await offlineCtx.startRendering();
            
            // Apply fades to prevent clicks at start/end
            this.applyFades(this.processedBuffer);
            
            // Restore original context
            this.audioContext = originalCtx;
            
            // Draw the processed waveform
            this.drawProcessedWaveform();
            
        } catch (error) {
            console.error('Render preview failed:', error);
            alert('Render preview failed. Please try again.');
        } finally {
            if (renderBtn) {
                renderBtn.disabled = false;
                renderBtn.classList.remove('rendering');
                renderBtn.querySelector('span').textContent = 'Render Preview';
            }
        }
    }
    
    // ========================================
    // EQ VISUALIZATION
    // ========================================
    
    drawEQCurve() {
        if (!this.eqCtx) return;
        
        const width = this.eqCanvas.clientWidth;
        const height = this.eqCanvas.clientHeight;
        
        this.eqCtx.clearRect(0, 0, width, height);
        
        // Draw background grid
        this.eqCtx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
        this.eqCtx.lineWidth = 1;
        
        // Horizontal lines (dB)
        for (let i = 0; i <= 4; i++) {
            const y = (height / 4) * i;
            this.eqCtx.beginPath();
            this.eqCtx.moveTo(0, y);
            this.eqCtx.lineTo(width, y);
            this.eqCtx.stroke();
        }
        
        // Get EQ values
        const bands = [
            { freq: 30, gain: this.effects.eq.subBass },
            { freq: 100, gain: this.effects.eq.bass },
            { freq: 300, gain: this.effects.eq.lowMid },
            { freq: 1000, gain: this.effects.eq.mid },
            { freq: 3000, gain: this.effects.eq.highMid },
            { freq: 8000, gain: this.effects.eq.treble },
            { freq: 16000, gain: this.effects.eq.air }
        ];
        
        // Draw EQ curve
        const gradient = this.eqCtx.createLinearGradient(0, 0, width, 0);
        gradient.addColorStop(0, '#ff00aa');
        gradient.addColorStop(0.5, '#00f0ff');
        gradient.addColorStop(1, '#7b2dff');
        
        this.eqCtx.beginPath();
        this.eqCtx.moveTo(0, height / 2);
        
        bands.forEach((band, i) => {
            const x = (width / (bands.length - 1)) * i;
            // Updated for ±40dB range
            const y = height / 2 - (band.gain / 40) * (height / 2);
            
            if (i === 0) {
                this.eqCtx.lineTo(x, y);
            } else {
                // Smooth curve
                const prevX = (width / (bands.length - 1)) * (i - 1);
                const prevY = height / 2 - (bands[i - 1].gain / 40) * (height / 2);
                const cpX = (prevX + x) / 2;
                this.eqCtx.bezierCurveTo(cpX, prevY, cpX, y, x, y);
            }
        });
        
        this.eqCtx.lineTo(width, height / 2);
        this.eqCtx.strokeStyle = gradient;
        this.eqCtx.lineWidth = 2;
        this.eqCtx.stroke();
        
        // Fill under curve
        this.eqCtx.lineTo(width, height);
        this.eqCtx.lineTo(0, height);
        this.eqCtx.closePath();
        
        const fillGradient = this.eqCtx.createLinearGradient(0, 0, 0, height);
        fillGradient.addColorStop(0, 'rgba(0, 240, 255, 0.2)');
        fillGradient.addColorStop(1, 'rgba(0, 240, 255, 0)');
        this.eqCtx.fillStyle = fillGradient;
        this.eqCtx.fill();
    }
    
    // ========================================
    // EFFECT PROCESSING
    // ========================================
    
    createEffectChain() {
        const ctx = this.audioContext;
        this.effectNodes = {};
        
        // Start with master gain
        this.masterGain = ctx.createGain();
        this.masterGain.gain.value = document.getElementById('volumeSlider').value / 100;
        
        let currentNode = this.sourceNode;
        
        // Compressor
        if (this.effects.compressor.enabled) {
            const compressor = ctx.createDynamicsCompressor();
            compressor.threshold.value = this.effects.compressor.threshold;
            compressor.ratio.value = this.effects.compressor.ratio;
            compressor.attack.value = this.effects.compressor.attack / 1000;
            compressor.release.value = this.effects.compressor.release / 1000;
            currentNode.connect(compressor);
            currentNode = compressor;
            this.effectNodes.compressor = compressor;
        }
        
        // EQ
        if (this.effects.eq.enabled) {
            const eqChain = this.createEQChain();
            currentNode.connect(eqChain.input);
            currentNode = eqChain.output;
        }
        
        // Bass Enhancer
        if (this.effects.bassEnhancer.enabled) {
            const bassEnhancer = this.createBassEnhancer();
            currentNode.connect(bassEnhancer.input);
            currentNode = bassEnhancer.output;
        }
        
        // Filter
        if (this.effects.filter.enabled) {
            const filter = ctx.createBiquadFilter();
            filter.type = this.effects.filter.type;
            filter.frequency.value = this.effects.filter.frequency;
            filter.Q.value = this.effects.filter.resonance;
            currentNode.connect(filter);
            currentNode = filter;
            this.effectNodes.filter = filter;
        }
        
        // Distortion
        if (this.effects.distortion.enabled) {
            const distortion = ctx.createWaveShaper();
            distortion.curve = this.createDistortionCurve(
                this.effects.distortion.amount,
                this.effects.distortion.type
            );
            distortion.oversample = '4x';
            
            // Add tone control (high-shelf filter)
            const toneFilter = ctx.createBiquadFilter();
            toneFilter.type = 'highshelf';
            toneFilter.frequency.value = 3000;
            toneFilter.gain.value = (this.effects.distortion.tone - 50) / 5;
            
            currentNode.connect(distortion);
            distortion.connect(toneFilter);
            currentNode = toneFilter;
            this.effectNodes.distortion = distortion;
        }
        
        // Bitcrusher (using script processor for simplicity)
        if (this.effects.bitcrusher.enabled) {
            const bitcrusher = this.createBitcrusher();
            currentNode.connect(bitcrusher);
            currentNode = bitcrusher;
            this.effectNodes.bitcrusher = bitcrusher;
        }
        
        // Lo-Fi
        if (this.effects.lofi.enabled) {
            const lofiChain = this.createLoFiEffect();
            currentNode.connect(lofiChain.input);
            currentNode = lofiChain.output;
        }
        
        // Ring Modulator
        if (this.effects.ringmod.enabled) {
            const ringmod = this.createRingModulator();
            currentNode.connect(ringmod.input);
            currentNode = ringmod.output;
        }
        
        // Tremolo
        if (this.effects.tremolo.enabled) {
            const tremolo = this.createTremolo();
            currentNode.connect(tremolo.input);
            currentNode = tremolo.output;
        }
        
        // Chorus
        if (this.effects.chorus.enabled) {
            const chorus = this.createChorus();
            currentNode.connect(chorus.input);
            currentNode = chorus.output;
        }
        
        // Phaser
        if (this.effects.phaser.enabled) {
            const phaser = this.createPhaser();
            currentNode.connect(phaser.input);
            currentNode = phaser.output;
        }
        
        // Flanger
        if (this.effects.flanger.enabled) {
            const flanger = this.createFlanger();
            currentNode.connect(flanger.input);
            currentNode = flanger.output;
        }
        
        // Delay
        if (this.effects.delay.enabled) {
            const delay = this.createDelay();
            currentNode.connect(delay.input);
            currentNode = delay.output;
        }
        
        // Reverb
        if (this.effects.reverb.enabled) {
            const reverb = this.createReverb();
            currentNode.connect(reverb.input);
            currentNode = reverb.output;
        }
        
        // Stereo Width
        if (this.effects.stereo.enabled) {
            const stereo = this.createStereoWidth();
            currentNode.connect(stereo.input);
            currentNode = stereo.output;
        }
        
        // Percussion Shaper
        if (this.effects.percussion.enabled) {
            const percussion = this.createPercussionEffect();
            currentNode.connect(percussion.input);
            currentNode = percussion.output;
        }
        
        // Connect to master gain
        currentNode.connect(this.masterGain);
        this.masterGain.connect(ctx.destination);
    }
    
    // EQ Chain with 7 bands - EXTREME VERSION
    createEQChain() {
        const ctx = this.audioContext;
        
        const input = ctx.createGain();
        const output = ctx.createGain();
        
        // Define frequency bands with higher Q for more focused/extreme boosts
        const bands = [
            { freq: 35, type: 'lowshelf', param: 'subBass', q: 0.9 },
            { freq: 100, type: 'peaking', param: 'bass', q: 2.5 },
            { freq: 350, type: 'peaking', param: 'lowMid', q: 2.0 },
            { freq: 1000, type: 'peaking', param: 'mid', q: 2.0 },
            { freq: 3500, type: 'peaking', param: 'highMid', q: 2.0 },
            { freq: 10000, type: 'peaking', param: 'treble', q: 1.5 },
            { freq: 16000, type: 'highshelf', param: 'air', q: 0.9 }
        ];
        
        this.eqFilters = {};
        let currentNode = input;
        
        bands.forEach(band => {
            const filter = ctx.createBiquadFilter();
            filter.type = band.type;
            filter.frequency.value = band.freq;
            filter.Q.value = band.q;
            filter.gain.value = this.effects.eq[band.param];
            
            currentNode.connect(filter);
            currentNode = filter;
            this.eqFilters[band.param] = filter;
        });
        
        currentNode.connect(output);
        
        return { input, output };
    }
    
    // Bass Enhancer - EXTREME VERSION
    createBassEnhancer() {
        const ctx = this.audioContext;
        
        const input = ctx.createGain();
        const output = ctx.createGain();
        
        const amount = this.effects.bassEnhancer.amount / 100;
        const freq = this.effects.bassEnhancer.frequency;
        const subAmount = this.effects.bassEnhancer.subHarmonic / 100;
        
        // ========== MAIN BASS BOOST CHAIN ==========
        // Low-pass filter to isolate bass frequencies
        const lpf = ctx.createBiquadFilter();
        lpf.type = 'lowpass';
        lpf.frequency.value = freq * 3;
        lpf.Q.value = 1.2;
        
        // Primary bass boost - MASSIVE gain
        const bassBoost1 = ctx.createBiquadFilter();
        bassBoost1.type = 'peaking';
        bassBoost1.frequency.value = freq;
        bassBoost1.Q.value = 2.5;
        bassBoost1.gain.value = amount * 36; // Up to +36dB boost!
        
        // Secondary sub boost for extra rumble
        const bassBoost2 = ctx.createBiquadFilter();
        bassBoost2.type = 'lowshelf';
        bassBoost2.frequency.value = freq * 0.6;
        bassBoost2.gain.value = amount * 24;
        
        // ========== SUB-HARMONIC GENERATOR ==========
        // Creates frequencies an octave below using waveshaping
        const subFilter = ctx.createBiquadFilter();
        subFilter.type = 'lowpass';
        subFilter.frequency.value = freq;
        subFilter.Q.value = 3;
        
        // Waveshaper to generate harmonics (including subharmonics through distortion)
        const subWaveshaper = ctx.createWaveShaper();
        const subCurve = new Float32Array(44100);
        for (let i = 0; i < 44100; i++) {
            const x = (i * 2) / 44100 - 1;
            // Asymmetric waveshaping creates odd and even harmonics
            subCurve[i] = Math.tanh(x * 8) * 0.5 + Math.sin(x * Math.PI * 2) * 0.3;
        }
        subWaveshaper.curve = subCurve;
        
        // Sub filter after waveshaping to keep only low frequencies
        const subLPF = ctx.createBiquadFilter();
        subLPF.type = 'lowpass';
        subLPF.frequency.value = freq * 0.8;
        subLPF.Q.value = 2;
        
        const subGain = ctx.createGain();
        subGain.gain.value = subAmount * 2.5; // Much louder sub-harmonics
        
        // ========== SATURATION FOR WARMTH ==========
        const saturation = ctx.createWaveShaper();
        const satCurve = new Float32Array(44100);
        for (let i = 0; i < 44100; i++) {
            const x = (i * 2) / 44100 - 1;
            satCurve[i] = Math.tanh(x * (1 + amount * 3));
        }
        saturation.curve = satCurve;
        
        // ========== PUNCH MODE - Aggressive Transient Shaping ==========
        if (this.effects.bassEnhancer.punch) {
            const compressor = ctx.createDynamicsCompressor();
            compressor.threshold.value = -30;
            compressor.ratio.value = 12;
            compressor.attack.value = 0.0005; // Super fast attack
            compressor.release.value = 0.05;  // Fast release for punch
            compressor.knee.value = 0;
            
            // Makeup gain for punch
            const makeupGain = ctx.createGain();
            makeupGain.gain.value = 1 + amount * 1.5;
            
            input.connect(lpf);
            lpf.connect(compressor);
            compressor.connect(makeupGain);
            makeupGain.connect(bassBoost1);
        } else {
            input.connect(lpf);
            lpf.connect(bassBoost1);
        }
        
        bassBoost1.connect(bassBoost2);
        bassBoost2.connect(saturation);
        
        // Dry path with slight reduction to let bass come through
        const dryGain = ctx.createGain();
        dryGain.gain.value = 1 - (amount * 0.3);
        input.connect(dryGain);
        
        // Sub-harmonic generation chain
        input.connect(subFilter);
        subFilter.connect(subWaveshaper);
        subWaveshaper.connect(subLPF);
        subLPF.connect(subGain);
        
        // Mix everything to output
        saturation.connect(output);
        dryGain.connect(output);
        subGain.connect(output);
        
        return { input, output };
    }
    
    // Distortion curve generator - EXTREME VERSION
    createDistortionCurve(amount, type) {
        const samples = 44100;
        const curve = new Float32Array(samples);
        
        // Scale amount to be VERY dramatic
        const k = (amount / 100) * 300; // Doubled the intensity
        
        for (let i = 0; i < samples; i++) {
            const x = (i * 2) / samples - 1;
            
            switch (type) {
                case 'soft':
                    // Warm saturation - but more aggressive
                    curve[i] = Math.tanh(k * x / 4) * 0.95;
                    break;
                case 'hard':
                    // BRUTAL digital clipping
                    const threshold = Math.max(0.01, 1 / (1 + k / 8));
                    curve[i] = Math.max(-1, Math.min(1, x / threshold));
                    break;
                case 'fuzz':
                    // EXTREME broken/destroyed sound
                    const fuzzAmount = k / 50;
                    if (k > 30) {
                        // Square wave with some noise
                        curve[i] = x > 0 ? 1 : -1;
                        // Add some grit
                        curve[i] *= 0.9 + Math.random() * 0.1;
                    } else {
                        curve[i] = Math.sign(x) * Math.pow(Math.abs(x), 0.1);
                    }
                    break;
                case 'overdrive':
                    // Tube-like asymmetric - cranked to 11
                    const drive = 1 + k / 5;
                    if (x >= 0) {
                        curve[i] = 1 - Math.exp(-drive * x);
                    } else {
                        curve[i] = -(1 - Math.exp(drive * x * 0.8));
                    }
                    // Add even harmonics
                    curve[i] = curve[i] * 0.8 + Math.tanh(x * drive * 2) * 0.2;
                    break;
                default:
                    curve[i] = Math.tanh(k * x / 5);
            }
        }
        
        return curve;
    }
    
    // Bitcrusher effect
    createBitcrusher() {
        const ctx = this.audioContext;
        const bufferSize = 4096;
        
        const scriptProcessor = ctx.createScriptProcessor(bufferSize, 2, 2);
        const bitDepth = this.effects.bitcrusher.bitDepth;
        const sampleReduction = this.effects.bitcrusher.sampleReduction;
        
        let lastSampleL = 0;
        let lastSampleR = 0;
        let sampleCount = 0;
        
        scriptProcessor.onaudioprocess = (e) => {
            const inputL = e.inputBuffer.getChannelData(0);
            const inputR = e.inputBuffer.getChannelData(1);
            const outputL = e.outputBuffer.getChannelData(0);
            const outputR = e.outputBuffer.getChannelData(1);
            
            const step = Math.pow(0.5, bitDepth);
            
            for (let i = 0; i < bufferSize; i++) {
                sampleCount++;
                
                if (sampleCount >= sampleReduction) {
                    lastSampleL = step * Math.floor(inputL[i] / step + 0.5);
                    lastSampleR = step * Math.floor(inputR[i] / step + 0.5);
                    sampleCount = 0;
                }
                
                outputL[i] = lastSampleL;
                outputR[i] = lastSampleR;
            }
        };
        
        return scriptProcessor;
    }
    
    // Lo-Fi effect - EXTREME VERSION
    createLoFiEffect() {
        const ctx = this.audioContext;
        const amount = this.effects.lofi.amount / 100;
        const style = this.effects.lofi.style;
        
        const input = ctx.createGain();
        const output = ctx.createGain();
        
        // Low-pass filter
        const lpf = ctx.createBiquadFilter();
        lpf.type = 'lowpass';
        
        // High-pass filter
        const hpf = ctx.createBiquadFilter();
        hpf.type = 'highpass';
        
        // Set frequencies based on style - MUCH more dramatic differences
        switch (style) {
            case 'tape':
                lpf.frequency.value = 14000 - (amount * 12000); // Can go very dark
                hpf.frequency.value = 30 + (amount * 150);
                lpf.Q.value = 1 + amount * 2;
                break;
            case 'vinyl':
                lpf.frequency.value = 10000 - (amount * 9000);
                hpf.frequency.value = 50 + (amount * 250);
                lpf.Q.value = 2 + amount * 3;
                break;
            case 'radio':
                lpf.frequency.value = 6000 - (amount * 5000); // Can go to 1kHz
                hpf.frequency.value = 150 + (amount * 650); // Can go to 800Hz
                lpf.Q.value = 3 + amount * 5;
                break;
            case 'phone':
                lpf.frequency.value = 4000 - (amount * 2500); // Narrower band
                hpf.frequency.value = 250 + (amount * 550);
                lpf.Q.value = 5 + amount * 8;
                hpf.Q.value = 4 + amount * 6;
                break;
        }
        
        // Add MORE saturation for crunch
        const saturation = ctx.createWaveShaper();
        saturation.curve = this.createDistortionCurve(amount * 60, 'soft');
        
        // Add second filter stage for more extreme narrowing
        const lpf2 = ctx.createBiquadFilter();
        lpf2.type = 'lowpass';
        lpf2.frequency.value = lpf.frequency.value * 1.2;
        lpf2.Q.value = lpf.Q.value * 0.7;
        
        input.connect(hpf);
        hpf.connect(lpf);
        lpf.connect(lpf2);
        lpf2.connect(saturation);
        saturation.connect(output);
        
        return { input, output };
    }
    
    // Ring Modulator - EXTREME VERSION with multiple carriers
    createRingModulator() {
        const ctx = this.audioContext;
        
        const input = ctx.createGain();
        const output = ctx.createGain();
        const dryGain = ctx.createGain();
        const wetGain = ctx.createGain();
        
        const mix = this.effects.ringmod.mix / 100;
        dryGain.gain.value = 1 - mix;
        wetGain.gain.value = mix * 1.5; // Louder wet signal
        
        const freq = this.effects.ringmod.frequency;
        
        // Create MULTIPLE oscillators for richer modulation
        const oscillator1 = ctx.createOscillator();
        oscillator1.type = 'sine';
        oscillator1.frequency.value = freq;
        oscillator1.start();
        
        const oscillator2 = ctx.createOscillator();
        oscillator2.type = 'sine';
        oscillator2.frequency.value = freq * 1.5; // Perfect fifth
        oscillator2.start();
        
        const oscillator3 = ctx.createOscillator();
        oscillator3.type = 'square';
        oscillator3.frequency.value = freq * 0.5; // Octave below
        oscillator3.start();
        
        // Mix the modulators
        const modMix = ctx.createGain();
        modMix.gain.value = 1;
        
        const osc1Gain = ctx.createGain();
        osc1Gain.gain.value = 0.6;
        const osc2Gain = ctx.createGain();
        osc2Gain.gain.value = 0.25;
        const osc3Gain = ctx.createGain();
        osc3Gain.gain.value = 0.15;
        
        oscillator1.connect(osc1Gain);
        oscillator2.connect(osc2Gain);
        oscillator3.connect(osc3Gain);
        
        osc1Gain.connect(modMix);
        osc2Gain.connect(modMix);
        osc3Gain.connect(modMix);
        
        // Create gain node for modulation
        const modulationGain = ctx.createGain();
        modulationGain.gain.value = 0;
        
        modMix.connect(modulationGain.gain);
        input.connect(modulationGain);
        
        input.connect(dryGain);
        modulationGain.connect(wetGain);
        dryGain.connect(output);
        wetGain.connect(output);
        
        this.effectNodes.ringmodOsc = oscillator1;
        this.effectNodes.ringmodOsc2 = oscillator2;
        this.effectNodes.ringmodOsc3 = oscillator3;
        this.activeNodes.push(oscillator1, oscillator2, oscillator3);
        
        return { input, output };
    }
    
    // Tremolo - EXTREME VERSION with full depth modulation
    createTremolo() {
        const ctx = this.audioContext;
        
        const input = ctx.createGain();
        const output = ctx.createGain();
        const tremoloGain = ctx.createGain();
        
        const oscillator = ctx.createOscillator();
        oscillator.type = this.effects.tremolo.wave;
        oscillator.frequency.value = this.effects.tremolo.rate;
        oscillator.start();
        
        // Full depth goes from complete silence to full volume
        const depth = this.effects.tremolo.depth / 100;
        const depthGain = ctx.createGain();
        depthGain.gain.value = depth * 0.5; // Can now modulate from 0 to 1
        
        oscillator.connect(depthGain);
        depthGain.connect(tremoloGain.gain);
        
        // Base gain is lower so modulation is more apparent
        tremoloGain.gain.value = 1 - (depth * 0.5);
        
        input.connect(tremoloGain);
        tremoloGain.connect(output);
        
        this.effectNodes.tremoloOsc = oscillator;
        this.activeNodes.push(oscillator);
        
        return { input, output };
    }
    
    // Chorus - EXTREME VERSION with multiple voices
    createChorus() {
        const ctx = this.audioContext;
        
        const input = ctx.createGain();
        const output = ctx.createGain();
        const dryGain = ctx.createGain();
        const wetGain = ctx.createGain();
        
        const mix = this.effects.chorus.mix / 100;
        dryGain.gain.value = 1 - mix * 0.6;
        wetGain.gain.value = mix * 1.5; // Louder wet signal
        
        const depth = this.effects.chorus.depth / 100;
        const rate = this.effects.chorus.rate;
        
        // Create MULTIPLE delay lines for thick chorus
        const delays = [];
        const lfos = [];
        const lfoGains = [];
        
        // 4 voice chorus for extreme thickness
        const voiceOffsets = [0.02, 0.025, 0.032, 0.038];
        const phaseOffsets = [0, 0.25, 0.5, 0.75];
        
        for (let i = 0; i < 4; i++) {
            const delay = ctx.createDelay();
            delay.delayTime.value = voiceOffsets[i];
            delays.push(delay);
            
            const lfo = ctx.createOscillator();
            lfo.type = 'sine';
            lfo.frequency.value = rate * (0.8 + i * 0.15);
            lfo.start(ctx.currentTime + phaseOffsets[i] / rate);
            lfos.push(lfo);
            
            const lfoGain = ctx.createGain();
            // Much deeper modulation
            lfoGain.gain.value = depth * 0.012 * (1 + i * 0.2);
            lfoGains.push(lfoGain);
            
            lfo.connect(lfoGain);
            lfoGain.connect(delay.delayTime);
            
            input.connect(delay);
            delay.connect(wetGain);
        }
        
        input.connect(dryGain);
        dryGain.connect(output);
        wetGain.connect(output);
        
        this.effectNodes.chorusLfo = lfos[0];
        this.effectNodes.chorusLfos = lfos;
        lfos.forEach(lfo => this.activeNodes.push(lfo));
        
        return { input, output };
    }
    
    // Phaser - EXTREME VERSION with more stages
    createPhaser() {
        const ctx = this.audioContext;
        
        const input = ctx.createGain();
        const output = ctx.createGain();
        
        // Create MORE all-pass filters for deeper phasing
        const stages = 12; // Doubled the stages!
        const filters = [];
        
        for (let i = 0; i < stages; i++) {
            const filter = ctx.createBiquadFilter();
            filter.type = 'allpass';
            filter.frequency.value = 200 + (i * 400);
            filter.Q.value = 2 + (i * 0.3); // Higher Q for more resonance
            filters.push(filter);
        }
        
        // Chain filters
        input.connect(filters[0]);
        for (let i = 0; i < stages - 1; i++) {
            filters[i].connect(filters[i + 1]);
        }
        
        // LFO with wider sweep
        const lfo = ctx.createOscillator();
        lfo.type = 'sine';
        lfo.frequency.value = this.effects.phaser.rate;
        lfo.start();
        
        const lfoGain = ctx.createGain();
        const depth = this.effects.phaser.depth / 100;
        lfoGain.gain.value = depth * 6000; // Much wider sweep
        
        lfo.connect(lfoGain);
        filters.forEach(f => lfoGain.connect(f.frequency));
        
        // More aggressive feedback
        const feedback = ctx.createGain();
        feedback.gain.value = this.effects.phaser.feedback / 100 * 0.95;
        filters[stages - 1].connect(feedback);
        feedback.connect(filters[0]);
        
        // Mix favoring wet signal
        const dryGain = ctx.createGain();
        dryGain.gain.value = 0.4;
        const wetGain = ctx.createGain();
        wetGain.gain.value = 0.7;
        
        input.connect(dryGain);
        filters[stages - 1].connect(wetGain);
        dryGain.connect(output);
        wetGain.connect(output);
        
        this.effectNodes.phaserLfo = lfo;
        this.activeNodes.push(lfo);
        
        return { input, output };
    }
    
    // Flanger - EXTREME VERSION with jet-plane sweep
    createFlanger() {
        const ctx = this.audioContext;
        
        const input = ctx.createGain();
        const output = ctx.createGain();
        
        const depth = this.effects.flanger.depth / 100;
        const rate = this.effects.flanger.rate;
        
        // Two delay lines for stereo flanging
        const delayL = ctx.createDelay();
        const delayR = ctx.createDelay();
        delayL.delayTime.value = 0.003;
        delayR.delayTime.value = 0.004;
        
        // LFOs with slight offset for stereo
        const lfoL = ctx.createOscillator();
        const lfoR = ctx.createOscillator();
        lfoL.type = 'sine';
        lfoR.type = 'sine';
        lfoL.frequency.value = rate;
        lfoR.frequency.value = rate * 1.02;
        lfoL.start();
        lfoR.start();
        
        const lfoGainL = ctx.createGain();
        const lfoGainR = ctx.createGain();
        // Much deeper modulation for extreme metallic sweeps
        lfoGainL.gain.value = depth * 0.015;
        lfoGainR.gain.value = depth * 0.015;
        
        lfoL.connect(lfoGainL);
        lfoR.connect(lfoGainR);
        lfoGainL.connect(delayL.delayTime);
        lfoGainR.connect(delayR.delayTime);
        
        // HEAVY feedback for resonant comb filtering
        const feedbackL = ctx.createGain();
        const feedbackR = ctx.createGain();
        const fbAmount = this.effects.flanger.feedback / 100 * 0.97;
        feedbackL.gain.value = fbAmount;
        feedbackR.gain.value = -fbAmount; // Inverted for variation
        
        const dryGain = ctx.createGain();
        dryGain.gain.value = 0.4;
        const wetGain = ctx.createGain();
        wetGain.gain.value = 0.8;
        
        input.connect(dryGain);
        input.connect(delayL);
        input.connect(delayR);
        
        delayL.connect(feedbackL);
        delayR.connect(feedbackR);
        feedbackL.connect(delayL);
        feedbackR.connect(delayR);
        
        delayL.connect(wetGain);
        delayR.connect(wetGain);
        dryGain.connect(output);
        wetGain.connect(output);
        
        this.effectNodes.flangerLfo = lfoL;
        this.effectNodes.flangerLfoR = lfoR;
        this.activeNodes.push(lfoL, lfoR);
        
        return { input, output };
    }
    
    // Delay - EXTREME VERSION with filtering and modulation
    createDelay() {
        const ctx = this.audioContext;
        
        const input = ctx.createGain();
        const output = ctx.createGain();
        
        const dryGain = ctx.createGain();
        const wetGain = ctx.createGain();
        
        const mix = this.effects.delay.mix / 100;
        dryGain.gain.value = 1;
        wetGain.gain.value = mix * 1.2; // Slightly louder wet
        
        const delayTime = this.effects.delay.time / 1000;
        const fbAmount = this.effects.delay.feedback / 100;
        
        if (this.effects.delay.pingPong) {
            // Ping-pong delay with filtering
            const delayL = ctx.createDelay(5);
            const delayR = ctx.createDelay(5);
            delayL.delayTime.value = delayTime;
            delayR.delayTime.value = delayTime;
            
            // Add filtering in feedback for analog character
            const filterL = ctx.createBiquadFilter();
            const filterR = ctx.createBiquadFilter();
            filterL.type = 'lowpass';
            filterR.type = 'lowpass';
            filterL.frequency.value = 6000 - (fbAmount * 4000);
            filterR.frequency.value = 6000 - (fbAmount * 4000);
            
            const feedbackL = ctx.createGain();
            const feedbackR = ctx.createGain();
            feedbackL.gain.value = Math.min(fbAmount * 1.1, 0.98);
            feedbackR.gain.value = Math.min(fbAmount * 1.1, 0.98);
            
            // Slight saturation in feedback
            const satL = ctx.createWaveShaper();
            const satR = ctx.createWaveShaper();
            const satCurve = new Float32Array(44100);
            for (let i = 0; i < 44100; i++) {
                const x = (i * 2) / 44100 - 1;
                satCurve[i] = Math.tanh(x * 1.5);
            }
            satL.curve = satCurve;
            satR.curve = satCurve;
            
            const merger = ctx.createChannelMerger(2);
            
            input.connect(delayL);
            delayL.connect(filterL);
            filterL.connect(satL);
            satL.connect(feedbackL);
            feedbackL.connect(delayR);
            delayR.connect(filterR);
            filterR.connect(satR);
            satR.connect(feedbackR);
            feedbackR.connect(delayL);
            
            delayL.connect(merger, 0, 0);
            delayR.connect(merger, 0, 1);
            
            input.connect(dryGain);
            merger.connect(wetGain);
            dryGain.connect(output);
            wetGain.connect(output);
        } else {
            // Standard delay with modulation
            const delay = ctx.createDelay(5);
            delay.delayTime.value = delayTime;
            
            // Add subtle modulation for chorus-like delays
            const modLfo = ctx.createOscillator();
            modLfo.type = 'sine';
            modLfo.frequency.value = 0.5;
            modLfo.start();
            
            const modGain = ctx.createGain();
            modGain.gain.value = 0.002;
            modLfo.connect(modGain);
            modGain.connect(delay.delayTime);
            
            // Filter in feedback
            const filter = ctx.createBiquadFilter();
            filter.type = 'lowpass';
            filter.frequency.value = 8000 - (fbAmount * 5000);
            
            const feedback = ctx.createGain();
            feedback.gain.value = Math.min(fbAmount * 1.1, 0.98);
            
            input.connect(delay);
            delay.connect(filter);
            filter.connect(feedback);
            feedback.connect(delay);
            
            input.connect(dryGain);
            delay.connect(wetGain);
            dryGain.connect(output);
            wetGain.connect(output);
            
            this.effectNodes.delayMod = modLfo;
            this.activeNodes.push(modLfo);
        }
        
        return { input, output };
    }
    
    // Reverb - EXTREME VERSION with pre-delay and filtering
    createReverb() {
        const ctx = this.audioContext;
        
        const input = ctx.createGain();
        const output = ctx.createGain();
        
        const dryGain = ctx.createGain();
        const wetGain = ctx.createGain();
        
        const mix = this.effects.reverb.mix / 100;
        // At 100% mix, almost no dry signal
        dryGain.gain.value = 1 - mix * 0.9;
        wetGain.gain.value = mix * 1.5; // Louder reverb
        
        // Add pre-delay for clarity
        const preDelay = ctx.createDelay();
        preDelay.delayTime.value = 0.02;
        
        // Create convolver with generated impulse response
        const convolver = ctx.createConvolver();
        convolver.buffer = this.createReverbImpulse();
        
        // High-pass filter on reverb to prevent mud
        const hpf = ctx.createBiquadFilter();
        hpf.type = 'highpass';
        hpf.frequency.value = 80;
        
        input.connect(dryGain);
        input.connect(preDelay);
        preDelay.connect(convolver);
        convolver.connect(hpf);
        hpf.connect(wetGain);
        dryGain.connect(output);
        wetGain.connect(output);
        
        return { input, output };
    }
    
    createReverbImpulse() {
        const ctx = this.audioContext;
        const decay = this.effects.reverb.decay;
        const type = this.effects.reverb.type;
        
        // EXTREME reverb parameters - MASSIVE differences between types
        let length, diffusion, density, earlyReflections, modulation;
        switch (type) {
            case 'room':
                length = 1.2;
                diffusion = 0.5;
                density = 0.75;
                earlyReflections = 0.4;
                modulation = 0.1;
                break;
            case 'hall':
                length = 4;
                diffusion = 0.8;
                density = 0.9;
                earlyReflections = 0.25;
                modulation = 0.15;
                break;
            case 'cathedral':
                length = 10; // MASSIVE space
                diffusion = 0.95;
                density = 0.98;
                earlyReflections = 0.15;
                modulation = 0.2;
                break;
            case 'plate':
                length = 2;
                diffusion = 0.3;
                density = 0.99;
                earlyReflections = 0.6;
                modulation = 0.05;
                break;
            default:
                length = 3;
                diffusion = 0.85;
                density = 0.9;
                earlyReflections = 0.3;
                modulation = 0.15;
        }
        
        const sampleRate = ctx.sampleRate;
        const bufferLength = Math.floor(sampleRate * length * decay);
        const buffer = ctx.createBuffer(2, bufferLength, sampleRate);
        
        for (let channel = 0; channel < 2; channel++) {
            const channelData = buffer.getChannelData(channel);
            
            // Generate early reflections
            const numEarlyReflections = Math.floor(15 + earlyReflections * 30);
            for (let r = 0; r < numEarlyReflections; r++) {
                const pos = Math.floor(Math.random() * sampleRate * 0.1);
                const amp = (1 - r / numEarlyReflections) * earlyReflections * 0.5;
                if (pos < bufferLength) {
                    channelData[pos] += (Math.random() > 0.5 ? 1 : -1) * amp;
                }
            }
            
            // Generate diffuse tail
            for (let i = 0; i < bufferLength; i++) {
                const t = i / sampleRate;
                
                // Multi-stage decay for dramatic tail
                const earlyDecay = Math.exp(-t * 12 / decay) * 0.4;
                const midDecay = Math.exp(-t * 4 / (decay * diffusion)) * 0.4;
                const lateDecay = Math.exp(-t / (decay * diffusion * 1.5)) * 0.3;
                const envelope = earlyDecay + midDecay + lateDecay;
                
                // Add modulation for movement
                const mod = 1 + Math.sin(t * modulation * 20) * modulation * 0.3;
                
                // Dense noise
                const noise = (Math.random() * 2 - 1);
                const sample = noise * envelope * density * mod;
                
                channelData[i] += sample;
            }
            
            // Normalize the channel
            let maxVal = 0;
            for (let i = 0; i < bufferLength; i++) {
                maxVal = Math.max(maxVal, Math.abs(channelData[i]));
            }
            if (maxVal > 0) {
                for (let i = 0; i < bufferLength; i++) {
                    channelData[i] /= maxVal;
                }
            }
        }
        
        return buffer;
    }
    
    // Stereo Width
    createStereoWidth() {
        const ctx = this.audioContext;
        
        const input = ctx.createGain();
        const output = ctx.createGain();
        
        const splitter = ctx.createChannelSplitter(2);
        const merger = ctx.createChannelMerger(2);
        
        const width = this.effects.stereo.width / 100;
        const midGain = ctx.createGain();
        const sideGain = ctx.createGain();
        
        // Mid = (L + R) / 2, Side = (L - R) / 2
        const midL = ctx.createGain();
        const midR = ctx.createGain();
        const sideL = ctx.createGain();
        const sideR = ctx.createGain();
        
        midL.gain.value = 0.5;
        midR.gain.value = 0.5;
        sideL.gain.value = 0.5 * width;
        sideR.gain.value = -0.5 * width;
        
        input.connect(splitter);
        
        splitter.connect(midL, 0);
        splitter.connect(midR, 1);
        splitter.connect(sideL, 0);
        splitter.connect(sideR, 1);
        
        midL.connect(merger, 0, 0);
        midL.connect(merger, 0, 1);
        midR.connect(merger, 0, 0);
        midR.connect(merger, 0, 1);
        sideL.connect(merger, 0, 0);
        sideR.connect(merger, 0, 0);
        sideL.connect(merger, 0, 1);
        sideR.connect(merger, 0, 1);
        
        merger.connect(output);
        
        return { input, output };
    }
    
    // Percussion Shaper - Transforms the actual input sound into drum-like percussion
    // No added sounds - only modifies the original audio
    createPercussionEffect() {
        const ctx = this.audioContext;
        
        const input = ctx.createGain();
        const output = ctx.createGain();
        
        const attack = this.effects.percussion.attack / 100;
        const decay = this.effects.percussion.decay / 1000;
        const punch = this.effects.percussion.punch / 100;
        const tone = this.effects.percussion.tone / 100;
        const noiseAmount = this.effects.percussion.noise / 100;
        
        // ========== ENVELOPE SHAPER ==========
        // Uses compression to reshape the amplitude envelope
        // Fast attack emphasizes transients, decay controls sustain
        
        // First stage: Transient emphasis
        const transientComp = ctx.createDynamicsCompressor();
        transientComp.threshold.value = -50 + (attack * 40); // Lower = more compression
        transientComp.ratio.value = 1 + (attack * 15); // Higher attack = more ratio
        transientComp.attack.value = 0.0001; // Ultra fast to let transient through
        transientComp.release.value = decay; // Decay controls how fast volume drops
        transientComp.knee.value = 0; // Hard knee for punchy sound
        
        // Second stage: Gate-like effect using expansion
        // This cuts off the tail based on decay setting
        const gateComp = ctx.createDynamicsCompressor();
        gateComp.threshold.value = -40 + (decay * 100); // Higher threshold = shorter sound
        gateComp.ratio.value = 12;
        gateComp.attack.value = 0.0001;
        gateComp.release.value = Math.max(0.01, decay * 0.5);
        gateComp.knee.value = 0;
        
        // ========== PUNCH PROCESSING ==========
        // Parallel compression on the attack portion only
        const punchComp = ctx.createDynamicsCompressor();
        punchComp.threshold.value = -50;
        punchComp.ratio.value = 20;
        punchComp.attack.value = 0.0001;
        punchComp.release.value = 0.02; // Very short - only catches transient
        punchComp.knee.value = 0;
        
        const punchGain = ctx.createGain();
        punchGain.gain.value = punch * 2;
        
        // Makeup gain for punch
        const punchMakeup = ctx.createGain();
        punchMakeup.gain.value = 1 + punch * 3;
        
        // ========== TONE SHAPING (Frequency EQ) ==========
        // Sculpts the frequency content to match drum characteristics
        
        // Sub bass enhancement for kicks
        const subBass = ctx.createBiquadFilter();
        subBass.type = 'lowshelf';
        subBass.frequency.value = 80;
        subBass.gain.value = (1 - tone) * 24; // Low tone = more sub
        
        // Low-mid cut for clarity
        const lowMidCut = ctx.createBiquadFilter();
        lowMidCut.type = 'peaking';
        lowMidCut.frequency.value = 300;
        lowMidCut.Q.value = 2;
        lowMidCut.gain.value = -6 - (punch * 8); // Cut mud
        
        // Mid presence for attack
        const midPeak = ctx.createBiquadFilter();
        midPeak.type = 'peaking';
        midPeak.frequency.value = 800 + (tone * 3000);
        midPeak.Q.value = 2 + punch * 4;
        midPeak.gain.value = attack * 18; // Attack emphasis
        
        // High frequency for brightness/snap
        const highShelf = ctx.createBiquadFilter();
        highShelf.type = 'highshelf';
        highShelf.frequency.value = 4000;
        highShelf.gain.value = (tone - 0.5) * 30; // Tone controls brightness
        
        // Low-pass to tame harshness
        const lpf = ctx.createBiquadFilter();
        lpf.type = 'lowpass';
        lpf.frequency.value = 2000 + (tone * 16000);
        lpf.Q.value = 0.7;
        
        // High-pass to control low end
        const hpf = ctx.createBiquadFilter();
        hpf.type = 'highpass';
        hpf.frequency.value = 20 + ((1 - tone) * 200);
        hpf.Q.value = 0.7;
        
        // ========== NOISE FILTER (Applies to input signal) ==========
        // Instead of adding noise, this creates noise-like texture
        // by using a comb filter effect on the original sound
        const combDelay1 = ctx.createDelay();
        const combDelay2 = ctx.createDelay();
        const combDelay3 = ctx.createDelay();
        combDelay1.delayTime.value = 0.00023; // ~4.3kHz comb
        combDelay2.delayTime.value = 0.00031; // ~3.2kHz comb  
        combDelay3.delayTime.value = 0.00017; // ~5.9kHz comb
        
        const combMix = ctx.createGain();
        combMix.gain.value = noiseAmount * 0.4;
        
        const combFeedback = ctx.createGain();
        combFeedback.gain.value = noiseAmount * 0.3;
        
        // ========== SATURATION ==========
        const saturation = ctx.createWaveShaper();
        const satCurve = new Float32Array(44100);
        const satAmount = this.effects.percussion.saturate ? (1 + punch * 4) : 1;
        for (let i = 0; i < 44100; i++) {
            const x = (i * 2) / 44100 - 1;
            if (this.effects.percussion.saturate) {
                satCurve[i] = Math.tanh(x * satAmount);
            } else {
                satCurve[i] = x; // Bypass
            }
        }
        saturation.curve = satCurve;
        saturation.oversample = '2x';
        
        // ========== RESONANT FILTER (Pitch Envelope simulation) ==========
        // Creates a pitch-drop like effect by using a resonant filter sweep
        const resonantFilter = ctx.createBiquadFilter();
        resonantFilter.type = 'lowpass';
        if (this.effects.percussion.pitchEnv) {
            // High resonance creates tonal quality
            resonantFilter.frequency.value = 300 + (tone * 2000);
            resonantFilter.Q.value = 8 + punch * 10;
        } else {
            resonantFilter.frequency.value = 20000;
            resonantFilter.Q.value = 0.5;
        }
        
        // ========== CONNECT MAIN CHAIN ==========
        // Input -> HPF -> Transient Comp -> Gate -> Tone Shaping -> Saturation -> Output
        
        input.connect(hpf);
        hpf.connect(transientComp);
        transientComp.connect(gateComp);
        gateComp.connect(subBass);
        subBass.connect(lowMidCut);
        lowMidCut.connect(midPeak);
        midPeak.connect(highShelf);
        highShelf.connect(lpf);
        lpf.connect(saturation);
        saturation.connect(resonantFilter);
        resonantFilter.connect(output);
        
        // ========== PUNCH PARALLEL PATH ==========
        input.connect(punchComp);
        punchComp.connect(punchGain);
        punchGain.connect(punchMakeup);
        punchMakeup.connect(output);
        
        // ========== COMB FILTER PATH (Noise texture) ==========
        if (noiseAmount > 0) {
            input.connect(combDelay1);
            input.connect(combDelay2);
            input.connect(combDelay3);
            
            combDelay1.connect(combMix);
            combDelay2.connect(combMix);
            combDelay3.connect(combMix);
            
            // Feedback for metallic quality
            combDelay1.connect(combFeedback);
            combFeedback.connect(combDelay2);
            combDelay2.connect(combFeedback);
            
            combMix.connect(output);
        }
        
        return { input, output };
    }
    
    // Apply percussion preset
    applyPercussionPreset(preset) {
        // All presets now modify the ACTUAL sound, no added noise
        // "Noise" parameter now controls comb filtering for metallic texture
        const presets = {
            kick: {
                attack: 95, decay: 80, punch: 90, tone: 10, noise: 0, pitch: -12,
                pitchEnv: true, saturate: true
            },
            snare: {
                attack: 95, decay: 60, punch: 75, tone: 60, noise: 70, pitch: 0,
                pitchEnv: false, saturate: true
            },
            tom: {
                attack: 90, decay: 120, punch: 80, tone: 25, noise: 15, pitch: -5,
                pitchEnv: true, saturate: false
            },
            hihat: {
                attack: 100, decay: 20, punch: 50, tone: 100, noise: 95, pitch: 12,
                pitchEnv: false, saturate: false
            },
            clap: {
                attack: 85, decay: 100, punch: 60, tone: 65, noise: 80, pitch: 3,
                pitchEnv: false, saturate: true
            },
            rimshot: {
                attack: 100, decay: 15, punch: 100, tone: 80, noise: 40, pitch: 8,
                pitchEnv: false, saturate: true
            },
            timpani: {
                attack: 80, decay: 300, punch: 65, tone: 15, noise: 0, pitch: -18,
                pitchEnv: true, saturate: false
            },
            bongo: {
                attack: 95, decay: 50, punch: 85, tone: 50, noise: 25, pitch: 5,
                pitchEnv: true, saturate: false
            },
            conga: {
                attack: 90, decay: 100, punch: 75, tone: 35, noise: 20, pitch: 0,
                pitchEnv: true, saturate: false
            },
            shaker: {
                attack: 70, decay: 40, punch: 40, tone: 90, noise: 100, pitch: 10,
                pitchEnv: false, saturate: false
            }
        };
        
        const settings = presets[preset];
        if (!settings) return;
        
        // Apply settings
        this.effects.percussion.preset = preset;
        this.effects.percussion.attack = settings.attack;
        this.effects.percussion.decay = settings.decay;
        this.effects.percussion.punch = settings.punch;
        this.effects.percussion.tone = settings.tone;
        this.effects.percussion.noise = settings.noise;
        this.effects.percussion.pitch = settings.pitch;
        this.effects.percussion.pitchEnv = settings.pitchEnv;
        this.effects.percussion.saturate = settings.saturate;
        
        // Update UI knobs
        const knobParams = {
            percAttack: settings.attack,
            percDecay: settings.decay,
            percPunch: settings.punch,
            percTone: settings.tone,
            percNoise: settings.noise,
            percPitch: settings.pitch
        };
        
        Object.keys(knobParams).forEach(param => {
            const knob = document.querySelector(`.knob[data-param="${param}"]`);
            if (knob) {
                const min = parseFloat(knob.dataset.min);
                const max = parseFloat(knob.dataset.max);
                const value = knobParams[param];
                knob.dataset.value = value;
                
                const percent = (value - min) / (max - min);
                const rotation = percent * 270 - 135;
                knob.querySelector('.knob-indicator').style.transform = `translateX(-50%) rotate(${rotation}deg)`;
                
                const valueDisplay = knob.parentElement.querySelector('.knob-value');
                this.updateKnobDisplay(param, value, valueDisplay);
            }
        });
        
        // Update checkboxes
        const pitchEnvCheckbox = document.getElementById('percPitchEnv');
        const saturateCheckbox = document.getElementById('percSaturate');
        if (pitchEnvCheckbox) pitchEnvCheckbox.checked = settings.pitchEnv;
        if (saturateCheckbox) saturateCheckbox.checked = settings.saturate;
        
        // Restart playback
        this.restartPlaybackIfNeeded();
    }
    
    // ========================================
    // PITCH SHIFT WITH LENGTH PRESERVATION
    // ========================================
    
    // Granular pitch shifting that maintains original duration
    async createPitchShiftedBuffer(inputBuffer, semitones) {
        if (semitones === 0) return inputBuffer;
        
        const ctx = this.audioContext;
        const sampleRate = inputBuffer.sampleRate;
        const numChannels = inputBuffer.numberOfChannels;
        const originalLength = inputBuffer.length;
        const originalDuration = originalLength / sampleRate;
        
        // Calculate pitch ratio
        const pitchRatio = Math.pow(2, semitones / 12);
        
        // To maintain original duration when playing at pitchRatio speed:
        // - Pitch UP (pitchRatio > 1): Buffer plays faster, so we need MORE samples
        // - Pitch DOWN (pitchRatio < 1): Buffer plays slower, so we need FEWER samples
        // outputLength * (1/pitchRatio) = originalDuration
        // outputLength = originalDuration * pitchRatio * sampleRate
        const outputLength = Math.floor(originalLength * pitchRatio);
        
        // Granular parameters
        const grainSize = Math.floor(sampleRate * 0.04); // 40ms grains
        const hopSizeOutput = Math.floor(grainSize * 0.25); // 75% overlap in output
        const hopSizeInput = Math.floor(hopSizeOutput / pitchRatio); // Input hop scales inversely
        
        const outputBuffer = ctx.createBuffer(numChannels, outputLength, sampleRate);
        
        for (let channel = 0; channel < numChannels; channel++) {
            const inputData = inputBuffer.getChannelData(channel);
            const outputData = outputBuffer.getChannelData(channel);
            
            // Initialize output to zeros
            for (let i = 0; i < outputLength; i++) {
                outputData[i] = 0;
            }
            
            // Granular processing with PSOLA-like approach
            let inputPos = 0;
            let outputPos = 0;
            
            while (outputPos < outputLength - grainSize && inputPos < originalLength - grainSize) {
                // Read grain from input
                for (let i = 0; i < grainSize; i++) {
                    const inputIdx = Math.floor(inputPos) + i;
                    const outputIdx = outputPos + i;
                    
                    if (inputIdx < originalLength && outputIdx < outputLength) {
                        // Hann window for smooth overlap
                        const window = 0.5 * (1 - Math.cos(2 * Math.PI * i / grainSize));
                        outputData[outputIdx] += inputData[inputIdx] * window;
                    }
                }
                
                // Advance output by fixed hop
                outputPos += hopSizeOutput;
                // Advance input proportionally to maintain timing
                inputPos += hopSizeInput;
            }
            
            // Normalize to prevent clipping
            let maxVal = 0;
            for (let i = 0; i < outputLength; i++) {
                maxVal = Math.max(maxVal, Math.abs(outputData[i]));
            }
            if (maxVal > 0.99) {
                const scale = 0.99 / maxVal;
                for (let i = 0; i < outputLength; i++) {
                    outputData[i] *= scale;
                }
            }
        }
        
        return outputBuffer;
    }
    
    // ========================================
    // TIME STRETCH
    // ========================================
    
    async createStretchedBuffer() {
        if (!this.audioBuffer || !this.effects.timeStretch.enabled) {
            return this.audioBuffer;
        }
        
        const ratio = this.effects.timeStretch.ratio;
        if (ratio === 1) return this.audioBuffer;
        
        const mode = this.effects.timeStretch.mode;
        const grainSize = this.effects.timeStretch.grainSize / 1000; // Convert to seconds
        const smooth = this.effects.timeStretch.smooth / 100;
        
        const originalLength = this.audioBuffer.length;
        const newLength = Math.floor(originalLength * ratio);
        const numChannels = this.audioBuffer.numberOfChannels;
        const sampleRate = this.audioBuffer.sampleRate;
        
        const stretchedBuffer = this.audioContext.createBuffer(
            numChannels,
            newLength,
            sampleRate
        );
        
        const grainSamples = Math.floor(grainSize * sampleRate);
        const overlap = smooth * 0.5;
        const hopSize = Math.floor(grainSamples * (1 - overlap));
        
        for (let channel = 0; channel < numChannels; channel++) {
            const inputData = this.audioBuffer.getChannelData(channel);
            const outputData = stretchedBuffer.getChannelData(channel);
            
            // Apply mode-specific processing
            let scatter = 0;
            let pitchVar = 0;
            
            switch (mode) {
                case 'synth':
                    scatter = 0.1;
                    break;
                case 'drone':
                    scatter = 0.3;
                    break;
                case 'glitch':
                    scatter = 0.6;
                    pitchVar = 0.2;
                    break;
            }
            
            // Granular time stretching
            for (let outPos = 0; outPos < newLength; outPos += hopSize) {
                // Calculate input position
                let inPos = Math.floor((outPos / ratio));
                
                // Add scatter for drone/glitch modes
                if (scatter > 0) {
                    inPos += Math.floor((Math.random() - 0.5) * grainSamples * scatter);
                }
                inPos = Math.max(0, Math.min(originalLength - grainSamples, inPos));
                
                // Create grain with envelope
                for (let i = 0; i < grainSamples; i++) {
                    const outIdx = outPos + i;
                    if (outIdx >= newLength) break;
                    
                    const inIdx = inPos + i;
                    if (inIdx >= originalLength) break;
                    
                    // Hann window envelope
                    const envelope = 0.5 * (1 - Math.cos(2 * Math.PI * i / grainSamples));
                    
                    // Add sample with envelope
                    outputData[outIdx] += inputData[inIdx] * envelope;
                }
            }
            
            // Normalize
            let maxVal = 0;
            for (let i = 0; i < newLength; i++) {
                maxVal = Math.max(maxVal, Math.abs(outputData[i]));
            }
            if (maxVal > 0) {
                for (let i = 0; i < newLength; i++) {
                    outputData[i] /= maxVal;
                }
            }
        }
        
        return stretchedBuffer;
    }
    
    // ========================================
    // PLAYBACK CONTROLS
    // ========================================
    
    async play() {
        if (!this.audioBuffer) return;
        
        this.initAudioContext();
        
        // COMPLETELY stop all existing audio
        this.stopAllAudio();
        
        // Create new source
        this.sourceNode = this.audioContext.createBufferSource();
        this.activeNodes.push(this.sourceNode);
        
        // Get buffer (potentially stretched)
        let bufferToPlay = this.audioBuffer;
        
        if (this.effects.timeStretch.enabled && this.effects.timeStretch.ratio !== 1) {
            document.getElementById('processingIndicator').classList.add('active');
            bufferToPlay = await this.createStretchedBuffer();
            document.getElementById('processingIndicator').classList.remove('active');
        }
        
        // Handle pitch shifting with length preservation
        let pitchSemitones = 0;
        if (this.effects.noteSelect.enabled && this.effects.noteSelect.preserveLength) {
            pitchSemitones += this.effects.noteSelect.semitones;
        }
        if (this.effects.pitch.enabled && this.effects.noteSelect.enabled && this.effects.noteSelect.preserveLength) {
            // If note selector has preserve length, also include pitch shift semitones
            pitchSemitones += this.effects.pitch.semitones + (this.effects.pitch.cents / 100);
        }
        
        if (pitchSemitones !== 0 && this.effects.noteSelect.enabled && this.effects.noteSelect.preserveLength) {
            document.getElementById('processingIndicator').classList.add('active');
            bufferToPlay = await this.createPitchShiftedBuffer(bufferToPlay, pitchSemitones);
            document.getElementById('processingIndicator').classList.remove('active');
        }
        
        // Handle reverse effect
        if (this.effects.reverse.enabled) {
            const reversedBuffer = this.audioContext.createBuffer(
                bufferToPlay.numberOfChannels,
                bufferToPlay.length,
                bufferToPlay.sampleRate
            );
            
            for (let channel = 0; channel < bufferToPlay.numberOfChannels; channel++) {
                const sourceData = bufferToPlay.getChannelData(channel);
                const destData = reversedBuffer.getChannelData(channel);
                for (let i = 0; i < sourceData.length; i++) {
                    destData[i] = sourceData[sourceData.length - 1 - i];
                }
            }
            
            bufferToPlay = reversedBuffer;
        }
        
        this.sourceNode.buffer = bufferToPlay;
        
        // Handle pitch effects via playback rate
        // Skip if we already did granular pitch shifting with preserve length
        const didGranularPitchShift = this.effects.noteSelect.enabled && this.effects.noteSelect.preserveLength;
        
        if (!didGranularPitchShift) {
            let totalSemitones = 0;
            
            // Add pitch shift effect
            if (this.effects.pitch.enabled) {
                totalSemitones += this.effects.pitch.semitones + (this.effects.pitch.cents / 100);
            }
            
            // Add note selector effect (without preserve length)
            if (this.effects.noteSelect.enabled) {
                totalSemitones += this.effects.noteSelect.semitones;
            }
            
            // Apply combined pitch shift via playback rate
            if (totalSemitones !== 0) {
                this.sourceNode.playbackRate.value = Math.pow(2, totalSemitones / 12);
            } else if (this.effects.timeStretch.enabled && !this.effects.timeStretch.preservePitch) {
                // If not preserving pitch in time stretch, adjust playback rate
                this.sourceNode.playbackRate.value = 1 / this.effects.timeStretch.ratio;
            }
        } else {
            // With granular pitch shift, we need to apply the pitch ratio for the shift
            const pitchRatio = Math.pow(2, pitchSemitones / 12);
            this.sourceNode.playbackRate.value = pitchRatio;
        }
        
        this.sourceNode.loop = this.isLooping || (this.effects.timeStretch.enabled && this.effects.timeStretch.loop);
        
        // Create effect chain
        this.createEffectChain();
        
        // Handle end of playback
        this.sourceNode.onended = () => {
            if (!this.isLooping && !(this.effects.timeStretch.enabled && this.effects.timeStretch.loop)) {
                this.stop();
            }
        };
        
        // Calculate trim positions
        const duration = bufferToPlay.duration;
        const startOffset = this.trimStart * duration;
        const endOffset = this.trimEnd * duration;
        const playDuration = endOffset - startOffset;
        
        // Adjust pause time to be within trimmed region
        let offsetFromStart = this.pauseTime;
        if (offsetFromStart < startOffset) offsetFromStart = startOffset;
        if (offsetFromStart > endOffset) offsetFromStart = startOffset;
        
        // Start playback from trimmed region
        if (this.isLooping || (this.effects.timeStretch.enabled && this.effects.timeStretch.loop)) {
            // For looping, set loop points
            this.sourceNode.loopStart = startOffset;
            this.sourceNode.loopEnd = endOffset;
            this.sourceNode.start(0, offsetFromStart);
        } else {
            // For non-looping, play only the selected duration
            this.sourceNode.start(0, offsetFromStart, playDuration - (offsetFromStart - startOffset));
        }
        
        this.startTime = this.audioContext.currentTime - offsetFromStart;
        this.isPlaying = true;
        
        this.updatePlayButton();
        this.updateTimeDisplay();
    }
    
    // Stop ALL audio - source nodes, oscillators, everything
    stopAllAudio() {
        // Stop main source node
        if (this.sourceNode) {
            try {
                this.sourceNode.stop();
                this.sourceNode.disconnect();
            } catch (e) {}
            this.sourceNode = null;
        }
        
        // Stop all effect oscillators
        const oscKeys = [
            'ringmodOsc', 'ringmodOsc2', 'ringmodOsc3',
            'tremoloOsc', 
            'chorusLfo', 
            'phaserLfo', 
            'flangerLfo', 'flangerLfoR',
            'delayMod'
        ];
        
        oscKeys.forEach(key => {
            if (this.effectNodes[key]) {
                try {
                    this.effectNodes[key].stop();
                    this.effectNodes[key].disconnect();
                } catch (e) {}
                this.effectNodes[key] = null;
            }
        });
        
        // Stop chorus LFO array if exists
        if (this.effectNodes.chorusLfos) {
            this.effectNodes.chorusLfos.forEach(lfo => {
                try { 
                    lfo.stop(); 
                    lfo.disconnect();
                } catch (e) {}
            });
            this.effectNodes.chorusLfos = null;
        }
        
        // Stop all tracked active nodes
        this.activeNodes.forEach(node => {
            try {
                if (node.stop) node.stop();
                if (node.disconnect) node.disconnect();
            } catch (e) {}
        });
        this.activeNodes = [];
        
        // Disconnect master gain
        if (this.masterGain) {
            try {
                this.masterGain.disconnect();
            } catch (e) {}
            this.masterGain = null;
        }
        
        // Clear effect nodes
        this.effectNodes = {};
        this.eqFilters = {};
    }
    
    pause() {
        if (!this.isPlaying) return;
        
        // Calculate pause position relative to trim start
        const elapsed = this.audioContext.currentTime - this.startTime;
        this.pauseTime = elapsed;
        
        // Stop everything
        this.stopAllAudio();
        this.isPlaying = false;
        
        this.updatePlayButton();
    }
    
    stop() {
        // Stop all audio completely
        this.stopAllAudio();
        
        this.isPlaying = false;
        
        // Reset pause time to trim start position
        if (this.audioBuffer) {
            this.pauseTime = this.trimStart * this.audioBuffer.duration;
        } else {
            this.pauseTime = 0;
        }
        
        this.updatePlayButton();
        document.getElementById('currentTime').textContent = '0:00';
    }
    
    toggleLoop() {
        this.isLooping = !this.isLooping;
        if (this.sourceNode) {
            this.sourceNode.loop = this.isLooping;
        }
        document.getElementById('loopBtn').classList.toggle('active', this.isLooping);
    }
    
    updatePlayButton() {
        const playIcon = document.querySelector('.play-icon');
        const pauseIcon = document.querySelector('.pause-icon');
        
        if (this.isPlaying) {
            playIcon.style.display = 'none';
            pauseIcon.style.display = 'block';
            document.querySelector('.signal-text').textContent = 'Playing';
        } else {
            playIcon.style.display = 'block';
            pauseIcon.style.display = 'none';
            document.querySelector('.signal-text').textContent = this.audioBuffer ? 'Ready' : 'Waiting';
        }
    }
    
    updateTimeDisplay() {
        if (!this.isPlaying) return;
        
        const currentTime = this.audioContext.currentTime - this.startTime;
        document.getElementById('currentTime').textContent = this.formatTime(currentTime);
        
        requestAnimationFrame(() => this.updateTimeDisplay());
    }
    
    formatTime(seconds) {
        const mins = Math.floor(seconds / 60);
        const secs = Math.floor(seconds % 60);
        return `${mins}:${secs.toString().padStart(2, '0')}`;
    }
    
    // ========================================
    // EXPORT / SAVE
    // ========================================
    
    async exportAudio() {
        if (!this.audioBuffer) return;
        
        const processingIndicator = document.getElementById('processingIndicator');
        processingIndicator.classList.add('active');
        
        try {
            // Get potentially stretched buffer
            let bufferToExport = this.audioBuffer;
            
            if (this.effects.timeStretch.enabled && this.effects.timeStretch.ratio !== 1) {
                bufferToExport = await this.createStretchedBuffer();
            }
            
            // Handle reverse
            if (this.effects.reverse.enabled) {
                const reversedBuffer = this.audioContext.createBuffer(
                    bufferToExport.numberOfChannels,
                    bufferToExport.length,
                    bufferToExport.sampleRate
                );
                
                for (let channel = 0; channel < bufferToExport.numberOfChannels; channel++) {
                    const sourceData = bufferToExport.getChannelData(channel);
                    const destData = reversedBuffer.getChannelData(channel);
                    for (let i = 0; i < sourceData.length; i++) {
                        destData[i] = sourceData[sourceData.length - 1 - i];
                    }
                }
                
                bufferToExport = reversedBuffer;
            }
            
            // Calculate trim region
            const startSample = Math.floor(this.trimStart * bufferToExport.length);
            const endSample = Math.floor(this.trimEnd * bufferToExport.length);
            const trimmedLength = endSample - startSample;
            
            // Create trimmed buffer
            let trimmedBuffer = this.audioContext.createBuffer(
                bufferToExport.numberOfChannels,
                trimmedLength,
                bufferToExport.sampleRate
            );
            
            for (let channel = 0; channel < bufferToExport.numberOfChannels; channel++) {
                const sourceData = bufferToExport.getChannelData(channel);
                const destData = trimmedBuffer.getChannelData(channel);
                for (let i = 0; i < trimmedLength; i++) {
                    destData[i] = sourceData[startSample + i];
                }
            }
            
            // Handle pitch shifting with length preservation
            let pitchSemitonesExport = 0;
            if (this.effects.noteSelect.enabled && this.effects.noteSelect.preserveLength) {
                pitchSemitonesExport += this.effects.noteSelect.semitones;
                if (this.effects.pitch.enabled) {
                    pitchSemitonesExport += this.effects.pitch.semitones + (this.effects.pitch.cents / 100);
                }
            }
            
            if (pitchSemitonesExport !== 0 && this.effects.noteSelect.enabled && this.effects.noteSelect.preserveLength) {
                trimmedBuffer = await this.createPitchShiftedBuffer(trimmedBuffer, pitchSemitonesExport);
            }
            
            // Create offline context for rendering the trimmed buffer with effects
            const offlineCtx = new OfflineAudioContext(
                trimmedBuffer.numberOfChannels,
                trimmedBuffer.length,
                trimmedBuffer.sampleRate
            );
            
            // Save current context and swap to offline
            const originalCtx = this.audioContext;
            this.audioContext = offlineCtx;
            
            // Create source
            this.sourceNode = offlineCtx.createBufferSource();
            this.sourceNode.buffer = trimmedBuffer;
            
            // Handle pitch effects via playback rate (if not using preserve length)
            const didGranularPitchShiftExport = this.effects.noteSelect.enabled && this.effects.noteSelect.preserveLength;
            
            if (!didGranularPitchShiftExport) {
                let totalSemitones = 0;
                if (this.effects.pitch.enabled) {
                    totalSemitones += this.effects.pitch.semitones + (this.effects.pitch.cents / 100);
                }
                if (this.effects.noteSelect.enabled) {
                    totalSemitones += this.effects.noteSelect.semitones;
                }
                if (totalSemitones !== 0) {
                    this.sourceNode.playbackRate.value = Math.pow(2, totalSemitones / 12);
                }
            } else {
                // Apply pitch ratio for granular shifted buffer
                const pitchRatio = Math.pow(2, pitchSemitonesExport / 12);
                this.sourceNode.playbackRate.value = pitchRatio;
            }
            
            // Create effect chain
            this.createEffectChain();
            
            // Start and render
            this.sourceNode.start(0);
            const renderedBuffer = await offlineCtx.startRendering();
            
            // Restore original context
            this.audioContext = originalCtx;
            
            // Apply fade-in and fade-out to prevent clicks
            this.applyFades(renderedBuffer);
            
            // Convert to WAV
            const wavBlob = this.audioBufferToWav(renderedBuffer);
            
            // Download
            const format = document.getElementById('exportFormat').value;
            const fileName = document.getElementById('fileName').textContent.replace(/\.[^/.]+$/, '') + '_processed';
            
            const url = URL.createObjectURL(wavBlob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${fileName}.${format}`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            
        } catch (error) {
            console.error('Export failed:', error);
            alert('Export failed. Please try again.');
        } finally {
            processingIndicator.classList.remove('active');
        }
    }
    
    /**
     * Apply short fade-in and fade-out to prevent clicks/pops at audio boundaries
     * Uses a cosine curve for smooth, natural-sounding fades
     */
    applyFades(buffer, fadeInMs = 10, fadeOutMs = 15) {
        const sampleRate = buffer.sampleRate;
        const fadeInSamples = Math.min(Math.floor(sampleRate * fadeInMs / 1000), buffer.length / 4);
        const fadeOutSamples = Math.min(Math.floor(sampleRate * fadeOutMs / 1000), buffer.length / 4);
        
        for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
            const data = buffer.getChannelData(channel);
            
            // Apply fade-in (cosine curve for smooth start)
            for (let i = 0; i < fadeInSamples; i++) {
                // Cosine fade: starts at 0, smoothly rises to 1
                const gain = 0.5 * (1 - Math.cos(Math.PI * i / fadeInSamples));
                data[i] *= gain;
            }
            
            // Apply fade-out (cosine curve for smooth end)
            const fadeOutStart = buffer.length - fadeOutSamples;
            for (let i = 0; i < fadeOutSamples; i++) {
                // Cosine fade: starts at 1, smoothly falls to 0
                const gain = 0.5 * (1 + Math.cos(Math.PI * i / fadeOutSamples));
                data[fadeOutStart + i] *= gain;
            }
        }
    }
    
    audioBufferToWav(buffer) {
        const numChannels = buffer.numberOfChannels;
        const sampleRate = buffer.sampleRate;
        const format = 1; // PCM
        const bitDepth = 16;
        
        const bytesPerSample = bitDepth / 8;
        const blockAlign = numChannels * bytesPerSample;
        
        const samples = buffer.length;
        const dataSize = samples * blockAlign;
        const bufferSize = 44 + dataSize;
        
        const arrayBuffer = new ArrayBuffer(bufferSize);
        const view = new DataView(arrayBuffer);
        
        // Write WAV header
        const writeString = (offset, string) => {
            for (let i = 0; i < string.length; i++) {
                view.setUint8(offset + i, string.charCodeAt(i));
            }
        };
        
        writeString(0, 'RIFF');
        view.setUint32(4, bufferSize - 8, true);
        writeString(8, 'WAVE');
        writeString(12, 'fmt ');
        view.setUint32(16, 16, true);
        view.setUint16(20, format, true);
        view.setUint16(22, numChannels, true);
        view.setUint32(24, sampleRate, true);
        view.setUint32(28, sampleRate * blockAlign, true);
        view.setUint16(32, blockAlign, true);
        view.setUint16(34, bitDepth, true);
        writeString(36, 'data');
        view.setUint32(40, dataSize, true);
        
        // Write audio data
        const channelData = [];
        for (let c = 0; c < numChannels; c++) {
            channelData.push(buffer.getChannelData(c));
        }
        
        let offset = 44;
        for (let i = 0; i < samples; i++) {
            for (let c = 0; c < numChannels; c++) {
                const sample = Math.max(-1, Math.min(1, channelData[c][i]));
                const intSample = sample < 0 ? sample * 0x8000 : sample * 0x7FFF;
                view.setInt16(offset, intSample, true);
                offset += 2;
            }
        }
        
        return new Blob([arrayBuffer], { type: 'audio/wav' });
    }
    
    // ========================================
    // UI & EVENT HANDLERS
    // ========================================
    
    setupEventListeners() {
        // File upload
        document.getElementById('audioFile').addEventListener('change', (e) => {
            if (e.target.files[0]) {
                this.loadAudioFile(e.target.files[0]);
            }
        });
        
        // Transport controls
        document.getElementById('playBtn').addEventListener('click', () => {
            if (this.isPlaying) {
                this.pause();
            } else {
                this.play();
            }
        });
        
        document.getElementById('stopBtn').addEventListener('click', () => this.stop());
        document.getElementById('loopBtn').addEventListener('click', () => this.toggleLoop());
        
        // Volume
        document.getElementById('volumeSlider').addEventListener('input', (e) => {
            const value = e.target.value;
            document.getElementById('volumeValue').textContent = value + '%';
            if (this.masterGain) {
                this.masterGain.gain.value = value / 100;
            }
        });
        
        // Save
        document.getElementById('saveBtn').addEventListener('click', () => this.exportAudio());
        
        // Effect toggles
        document.querySelectorAll('.effect-toggle').forEach(toggle => {
            toggle.addEventListener('change', (e) => {
                const effect = e.target.dataset.effect;
                this.effects[effect].enabled = e.target.checked;
                e.target.closest('.effect-panel').classList.toggle('active', e.target.checked);
                
                // Restart playback to apply changes
                this.restartPlaybackIfNeeded();
            });
        });
        
        // Effect type selects - now with immediate restart
        this.setupTypeSelectors();
        
        // Checkbox options
        document.getElementById('pingPongDelay').addEventListener('change', (e) => {
            this.effects.delay.pingPong = e.target.checked;
            this.restartPlaybackIfNeeded();
        });
        
        const bassPunch = document.getElementById('bassPunch');
        if (bassPunch) {
            bassPunch.addEventListener('change', (e) => {
                this.effects.bassEnhancer.punch = e.target.checked;
                this.restartPlaybackIfNeeded();
            });
        }
        
        const preservePitch = document.getElementById('preservePitch');
        if (preservePitch) {
            preservePitch.addEventListener('change', (e) => {
                this.effects.timeStretch.preservePitch = e.target.checked;
                this.restartPlaybackIfNeeded();
            });
        }
        
        const loopStretch = document.getElementById('loopStretch');
        if (loopStretch) {
            loopStretch.addEventListener('change', (e) => {
                this.effects.timeStretch.loop = e.target.checked;
                if (this.sourceNode) {
                    this.sourceNode.loop = e.target.checked || this.isLooping;
                }
            });
        }
        
        // Reset all button
        document.getElementById('resetAllBtn').addEventListener('click', () => this.resetAllEffects());
        
        // Percussion presets
        this.setupPercussion();
        
        // Note selector
        this.setupNoteSelector();
    }
    
    setupNoteSelector() {
        // Piano keys
        const pianoKeys = document.querySelectorAll('.piano-key');
        pianoKeys.forEach(key => {
            key.addEventListener('click', (e) => {
                const note = e.currentTarget.dataset.note;
                const semitone = parseInt(e.currentTarget.dataset.semitone);
                
                // Update active state
                pianoKeys.forEach(k => k.classList.remove('active'));
                e.currentTarget.classList.add('active');
                
                // Store note info
                this.effects.noteSelect.note = note;
                this.effects.noteSelect.semitones = semitone + (this.effects.noteSelect.octave * 12);
                
                // Update display
                this.updateNoteDisplay();
                
                // Restart playback if needed
                this.restartPlaybackIfNeeded();
            });
        });
        
        // Octave buttons
        const octaveBtns = document.querySelectorAll('.octave-btn');
        octaveBtns.forEach(btn => {
            btn.addEventListener('click', (e) => {
                const octave = parseInt(e.currentTarget.dataset.octave);
                
                // Update active state
                octaveBtns.forEach(b => b.classList.remove('active'));
                e.currentTarget.classList.add('active');
                
                // Update octave
                this.effects.noteSelect.octave = octave;
                
                // Recalculate total semitones
                const activeKey = document.querySelector('.piano-key.active');
                if (activeKey) {
                    const baseSemitone = parseInt(activeKey.dataset.semitone);
                    this.effects.noteSelect.semitones = baseSemitone + (octave * 12);
                } else {
                    this.effects.noteSelect.semitones = octave * 12;
                }
                
                // Update display
                this.updateNoteDisplay();
                
                // Restart playback if needed
                this.restartPlaybackIfNeeded();
            });
        });
        
        // Set default C key as active
        const defaultKey = document.querySelector('.piano-key[data-note="C"]');
        if (defaultKey) defaultKey.classList.add('active');
        
        // Preserve length checkbox
        const preserveLengthCheckbox = document.getElementById('preserveLength');
        if (preserveLengthCheckbox) {
            preserveLengthCheckbox.addEventListener('change', (e) => {
                this.effects.noteSelect.preserveLength = e.target.checked;
                this.restartPlaybackIfNeeded();
            });
        }
        
        this.updateNoteDisplay();
    }
    
    updateNoteDisplay() {
        const noteDisplay = document.getElementById('selectedNoteDisplay');
        const shiftDisplay = document.getElementById('noteShiftDisplay');
        
        if (noteDisplay) {
            noteDisplay.textContent = `${this.effects.noteSelect.note}${this.effects.noteSelect.octave}`;
        }
        
        if (shiftDisplay) {
            const shift = this.effects.noteSelect.semitones;
            const sign = shift >= 0 ? '+' : '';
            shiftDisplay.textContent = `(${sign}${shift} semitones)`;
        }
    }
    
    setupPercussion() {
        // Percussion preset buttons
        const presetBtns = document.querySelectorAll('.percussion-preset-btn');
        presetBtns.forEach(btn => {
            btn.addEventListener('click', (e) => {
                const preset = e.currentTarget.dataset.preset;
                this.applyPercussionPreset(preset);
                
                // Update active state
                presetBtns.forEach(b => b.classList.remove('active'));
                e.currentTarget.classList.add('active');
            });
        });
        
        // Percussion checkboxes
        const pitchEnvCheckbox = document.getElementById('percPitchEnv');
        if (pitchEnvCheckbox) {
            pitchEnvCheckbox.addEventListener('change', (e) => {
                this.effects.percussion.pitchEnv = e.target.checked;
                this.restartPlaybackIfNeeded();
            });
        }
        
        const saturateCheckbox = document.getElementById('percSaturate');
        if (saturateCheckbox) {
            saturateCheckbox.addEventListener('change', (e) => {
                this.effects.percussion.saturate = e.target.checked;
                this.restartPlaybackIfNeeded();
            });
        }
    }
    
    setupTypeSelectors() {
        // Distortion type
        document.getElementById('distortionType').addEventListener('change', (e) => {
            this.effects.distortion.type = e.target.value;
            this.restartPlaybackIfNeeded();
        });
        
        // Filter type
        document.getElementById('filterType').addEventListener('change', (e) => {
            this.effects.filter.type = e.target.value;
            this.restartPlaybackIfNeeded();
        });
        
        // Reverb type
        document.getElementById('reverbType').addEventListener('change', (e) => {
            this.effects.reverb.type = e.target.value;
            this.restartPlaybackIfNeeded();
        });
        
        // Tremolo wave
        document.getElementById('tremoloWave').addEventListener('change', (e) => {
            this.effects.tremolo.wave = e.target.value;
            this.restartPlaybackIfNeeded();
        });
        
        // Lo-Fi style
        document.getElementById('lofiStyle').addEventListener('change', (e) => {
            this.effects.lofi.style = e.target.value;
            this.restartPlaybackIfNeeded();
        });
    }
    
    restartPlaybackIfNeeded() {
        if (this.isPlaying) {
            const currentTime = this.audioContext.currentTime - this.startTime;
            this.pauseTime = currentTime;
            // play() will call stopAllAudio() first
            this.play();
        }
    }
    
    setupEQ() {
        // EQ sliders
        const eqSliders = document.querySelectorAll('.eq-slider');
        eqSliders.forEach(slider => {
            slider.addEventListener('input', (e) => {
                const freq = e.target.dataset.freq;
                const value = parseFloat(e.target.value);
                
                // Map freq names to effect properties
                const freqMap = {
                    'sub': 'subBass',
                    'bass': 'bass',
                    'lowmid': 'lowMid',
                    'mid': 'mid',
                    'highmid': 'highMid',
                    'treble': 'treble',
                    'air': 'air'
                };
                
                const prop = freqMap[freq];
                if (prop) {
                    this.effects.eq[prop] = value;
                    
                    // Update display
                    const valDisplay = document.getElementById(`eq${prop.charAt(0).toUpperCase() + prop.slice(1)}Val`);
                    if (valDisplay) {
                        valDisplay.textContent = `${value > 0 ? '+' : ''}${value}dB`;
                    }
                    
                    // Update live if playing
                    if (this.eqFilters[prop]) {
                        this.eqFilters[prop].gain.value = value;
                    }
                    
                    this.drawEQCurve();
                }
            });
        });
        
        // EQ presets
        const presetBtns = document.querySelectorAll('.eq-preset-btn');
        presetBtns.forEach(btn => {
            btn.addEventListener('click', (e) => {
                const preset = e.target.dataset.preset;
                this.applyEQPreset(preset);
                
                // Update active state
                presetBtns.forEach(b => b.classList.remove('active'));
                e.target.classList.add('active');
            });
        });
        
        // Initial EQ curve
        setTimeout(() => this.drawEQCurve(), 100);
    }
    
    applyEQPreset(preset) {
        // EXTREME PRESETS - Much more dramatic
        const presets = {
            flat: { subBass: 0, bass: 0, lowMid: 0, mid: 0, highMid: 0, treble: 0, air: 0 },
            bassBoost: { subBass: 30, bass: 24, lowMid: 8, mid: -6, highMid: -8, treble: 0, air: 4 },
            bouncy: { subBass: 35, bass: 28, lowMid: -12, mid: 6, highMid: 10, treble: 16, air: 12 },
            bright: { subBass: -8, bass: -4, lowMid: 0, mid: 8, highMid: 18, treble: 28, air: 35 },
            warm: { subBass: 18, bass: 22, lowMid: 12, mid: 0, highMid: -16, treble: -24, air: -18 },
            scooped: { subBass: 28, bass: 18, lowMid: -20, mid: -30, highMid: -16, treble: 20, air: 28 }
        };
        
        const values = presets[preset];
        if (!values) return;
        
        // Apply values
        Object.keys(values).forEach(key => {
            this.effects.eq[key] = values[key];
            
            // Update sliders
            const freqMap = {
                'subBass': 'sub',
                'bass': 'bass',
                'lowMid': 'lowmid',
                'mid': 'mid',
                'highMid': 'highmid',
                'treble': 'treble',
                'air': 'air'
            };
            
            const slider = document.querySelector(`.eq-slider[data-freq="${freqMap[key]}"]`);
            if (slider) {
                slider.value = values[key];
            }
            
            // Update display
            const valDisplay = document.getElementById(`eq${key.charAt(0).toUpperCase() + key.slice(1)}Val`);
            if (valDisplay) {
                valDisplay.textContent = `${values[key] > 0 ? '+' : ''}${values[key]}dB`;
            }
            
            // Update live
            if (this.eqFilters[key]) {
                this.eqFilters[key].gain.value = values[key];
            }
        });
        
        this.drawEQCurve();
    }
    
    setupTimeStretch() {
        const stretchSlider = document.getElementById('stretchSlider');
        if (!stretchSlider) return;
        
        stretchSlider.addEventListener('input', (e) => {
            const value = parseFloat(e.target.value);
            this.effects.timeStretch.ratio = value;
            
            document.getElementById('stretchValue').textContent = `${value.toFixed(2)}x`;
            this.updateStretchDisplay();
        });
        
        // Stretch mode buttons
        const modeBtns = document.querySelectorAll('.stretch-mode-btn');
        modeBtns.forEach(btn => {
            btn.addEventListener('click', (e) => {
                const mode = e.target.dataset.mode;
                this.effects.timeStretch.mode = mode;
                
                modeBtns.forEach(b => b.classList.remove('active'));
                e.target.classList.add('active');
            });
        });
    }
    
    updateStretchDisplay() {
        if (!this.audioBuffer) {
            document.getElementById('stretchDuration').textContent = 'Original: 0:00 → New: 0:00';
            return;
        }
        
        const originalDuration = this.audioBuffer.duration;
        const newDuration = originalDuration * this.effects.timeStretch.ratio;
        
        document.getElementById('stretchDuration').textContent = 
            `Original: ${this.formatTime(originalDuration)} → New: ${this.formatTime(newDuration)}`;
    }
    
    setupKnobs() {
        const knobs = document.querySelectorAll('.knob');
        
        knobs.forEach(knob => {
            const param = knob.dataset.param;
            const min = parseFloat(knob.dataset.min);
            const max = parseFloat(knob.dataset.max);
            let value = parseFloat(knob.dataset.value);
            
            const indicator = knob.querySelector('.knob-indicator');
            const valueDisplay = knob.parentElement.querySelector('.knob-value');
            
            // Set initial rotation
            const updateKnob = () => {
                const percent = (value - min) / (max - min);
                const rotation = percent * 270 - 135;
                indicator.style.transform = `translateX(-50%) rotate(${rotation}deg)`;
                
                // Update value display
                this.updateKnobDisplay(param, value, valueDisplay);
                
                // Update effect parameter
                this.updateEffectParam(param, value);
            };
            
            updateKnob();
            
            // Knob interaction
            let isDragging = false;
            let startY = 0;
            let startValue = 0;
            
            knob.addEventListener('mousedown', (e) => {
                isDragging = true;
                startY = e.clientY;
                startValue = value;
                document.body.style.cursor = 'ns-resize';
                e.preventDefault();
            });
            
            document.addEventListener('mousemove', (e) => {
                if (!isDragging) return;
                
                const deltaY = startY - e.clientY;
                const range = max - min;
                const sensitivity = range / 200;
                
                value = Math.max(min, Math.min(max, startValue + deltaY * sensitivity));
                knob.dataset.value = value;
                updateKnob();
            });
            
            document.addEventListener('mouseup', () => {
                if (isDragging) {
                    isDragging = false;
                    document.body.style.cursor = '';
                    
                    // Restart playback to apply changes if needed
                    this.restartPlaybackIfNeeded();
                }
            });
            
            // Mouse wheel support
            knob.addEventListener('wheel', (e) => {
                e.preventDefault();
                const delta = e.deltaY > 0 ? -1 : 1;
                const range = max - min;
                const step = range / 100;
                
                value = Math.max(min, Math.min(max, value + delta * step * 5));
                knob.dataset.value = value;
                updateKnob();
            });
        });
    }
    
    updateKnobDisplay(param, value, display) {
        const formatters = {
            distortionAmount: v => `${Math.round(v)}%`,
            distortionTone: v => `${Math.round(v)}%`,
            bitDepth: v => Math.round(v),
            sampleReduction: v => `${Math.round(v)}x`,
            filterFreq: v => v >= 1000 ? `${(v/1000).toFixed(1)}kHz` : `${Math.round(v)}Hz`,
            filterResonance: v => v.toFixed(1),
            delayTime: v => `${Math.round(v)}ms`,
            delayFeedback: v => `${Math.round(v)}%`,
            delayMix: v => `${Math.round(v)}%`,
            reverbDecay: v => `${v.toFixed(1)}s`,
            reverbMix: v => `${Math.round(v)}%`,
            chorusRate: v => `${v.toFixed(1)}Hz`,
            chorusDepth: v => `${Math.round(v)}%`,
            chorusMix: v => `${Math.round(v)}%`,
            phaserRate: v => `${v.toFixed(1)}Hz`,
            phaserDepth: v => `${Math.round(v)}%`,
            phaserFeedback: v => `${Math.round(v)}%`,
            flangerRate: v => `${v.toFixed(1)}Hz`,
            flangerDepth: v => `${Math.round(v)}%`,
            flangerFeedback: v => `${Math.round(v)}%`,
            tremoloRate: v => `${v.toFixed(1)}Hz`,
            tremoloDepth: v => `${Math.round(v)}%`,
            ringmodFreq: v => `${Math.round(v)}Hz`,
            ringmodMix: v => `${Math.round(v)}%`,
            compThreshold: v => `${Math.round(v)}dB`,
            compRatio: v => `${Math.round(v)}:1`,
            compAttack: v => `${Math.round(v)}ms`,
            compRelease: v => `${Math.round(v)}ms`,
            lofiAmount: v => `${Math.round(v)}%`,
            lofiNoise: v => `${Math.round(v)}%`,
            pitchSemitones: v => `${Math.round(v)}st`,
            pitchCents: v => `${Math.round(v)}¢`,
            grainSize: v => `${Math.round(v)}ms`,
            grainDensity: v => Math.round(v),
            grainScatter: v => `${Math.round(v)}%`,
            stereoWidth: v => `${Math.round(v)}%`,
            bassAmount: v => `${Math.round(v)}%`,
            bassFreq: v => `${Math.round(v)}Hz`,
            subHarmonic: v => `${Math.round(v)}%`,
            stretchGrainSize: v => `${Math.round(v)}ms`,
            stretchSmooth: v => `${Math.round(v)}%`,
            percAttack: v => `${Math.round(v)}%`,
            percDecay: v => `${Math.round(v)}ms`,
            percPunch: v => `${Math.round(v)}%`,
            percTone: v => `${Math.round(v)}%`,
            percNoise: v => `${Math.round(v)}%`,
            percPitch: v => `${Math.round(v)}st`
        };
        
        display.textContent = formatters[param] ? formatters[param](value) : value;
    }
    
    updateEffectParam(param, value) {
        const paramMap = {
            distortionAmount: ['distortion', 'amount'],
            distortionTone: ['distortion', 'tone'],
            bitDepth: ['bitcrusher', 'bitDepth'],
            sampleReduction: ['bitcrusher', 'sampleReduction'],
            filterFreq: ['filter', 'frequency'],
            filterResonance: ['filter', 'resonance'],
            delayTime: ['delay', 'time'],
            delayFeedback: ['delay', 'feedback'],
            delayMix: ['delay', 'mix'],
            reverbDecay: ['reverb', 'decay'],
            reverbMix: ['reverb', 'mix'],
            chorusRate: ['chorus', 'rate'],
            chorusDepth: ['chorus', 'depth'],
            chorusMix: ['chorus', 'mix'],
            phaserRate: ['phaser', 'rate'],
            phaserDepth: ['phaser', 'depth'],
            phaserFeedback: ['phaser', 'feedback'],
            flangerRate: ['flanger', 'rate'],
            flangerDepth: ['flanger', 'depth'],
            flangerFeedback: ['flanger', 'feedback'],
            tremoloRate: ['tremolo', 'rate'],
            tremoloDepth: ['tremolo', 'depth'],
            ringmodFreq: ['ringmod', 'frequency'],
            ringmodMix: ['ringmod', 'mix'],
            compThreshold: ['compressor', 'threshold'],
            compRatio: ['compressor', 'ratio'],
            compAttack: ['compressor', 'attack'],
            compRelease: ['compressor', 'release'],
            lofiAmount: ['lofi', 'amount'],
            lofiNoise: ['lofi', 'noise'],
            pitchSemitones: ['pitch', 'semitones'],
            pitchCents: ['pitch', 'cents'],
            grainSize: ['granular', 'grainSize'],
            grainDensity: ['granular', 'density'],
            grainScatter: ['granular', 'scatter'],
            stereoWidth: ['stereo', 'width'],
            bassAmount: ['bassEnhancer', 'amount'],
            bassFreq: ['bassEnhancer', 'frequency'],
            subHarmonic: ['bassEnhancer', 'subHarmonic'],
            stretchGrainSize: ['timeStretch', 'grainSize'],
            stretchSmooth: ['timeStretch', 'smooth'],
            percAttack: ['percussion', 'attack'],
            percDecay: ['percussion', 'decay'],
            percPunch: ['percussion', 'punch'],
            percTone: ['percussion', 'tone'],
            percNoise: ['percussion', 'noise'],
            percPitch: ['percussion', 'pitch']
        };
        
        if (paramMap[param]) {
            const [effect, prop] = paramMap[param];
            this.effects[effect][prop] = value;
        }
    }
    
    resetAllEffects() {
        // Reset all toggles
        document.querySelectorAll('.effect-toggle').forEach(toggle => {
            toggle.checked = false;
            toggle.closest('.effect-panel').classList.remove('active');
        });
        
        // Reset effect states
        Object.keys(this.effects).forEach(effect => {
            this.effects[effect].enabled = false;
        });
        
        // Reset all knobs to default values
        document.querySelectorAll('.knob').forEach(knob => {
            const min = parseFloat(knob.dataset.min);
            const max = parseFloat(knob.dataset.max);
            
            // Reset based on common defaults
            const defaults = {
                distortionAmount: 50,
                distortionTone: 50,
                bitDepth: 16,
                sampleReduction: 1,
                filterFreq: 1000,
                filterResonance: 1,
                delayTime: 250,
                delayFeedback: 30,
                delayMix: 50,
                reverbDecay: 2,
                reverbMix: 30,
                chorusRate: 1.5,
                chorusDepth: 50,
                chorusMix: 50,
                phaserRate: 0.5,
                phaserDepth: 70,
                phaserFeedback: 50,
                flangerRate: 0.3,
                flangerDepth: 80,
                flangerFeedback: 60,
                tremoloRate: 5,
                tremoloDepth: 50,
                ringmodFreq: 440,
                ringmodMix: 50,
                compThreshold: -24,
                compRatio: 4,
                compAttack: 10,
                compRelease: 250,
                lofiAmount: 50,
                lofiNoise: 20,
                pitchSemitones: 0,
                pitchCents: 0,
                grainSize: 100,
                grainDensity: 10,
                grainScatter: 30,
                stereoWidth: 100,
                bassAmount: 50,
                bassFreq: 80,
                subHarmonic: 30,
                stretchGrainSize: 60,
                stretchSmooth: 70,
                percAttack: 80,
                percDecay: 100,
                percPunch: 60,
                percTone: 50,
                percNoise: 0,
                percPitch: 0
            };
            
            const param = knob.dataset.param;
            const newValue = defaults[param] !== undefined ? defaults[param] : parseFloat(knob.dataset.value);
            knob.dataset.value = newValue;
            
            // Update visual
            const percent = (newValue - min) / (max - min);
            const rotation = percent * 270 - 135;
            knob.querySelector('.knob-indicator').style.transform = `translateX(-50%) rotate(${rotation}deg)`;
            
            // Update display
            const valueDisplay = knob.parentElement.querySelector('.knob-value');
            this.updateKnobDisplay(param, newValue, valueDisplay);
            this.updateEffectParam(param, newValue);
        });
        
        // Reset selects
        document.getElementById('distortionType').value = 'soft';
        document.getElementById('filterType').value = 'lowpass';
        document.getElementById('reverbType').value = 'room';
        document.getElementById('tremoloWave').value = 'sine';
        document.getElementById('lofiStyle').value = 'tape';
        document.getElementById('pingPongDelay').checked = false;
        
        // Reset EQ
        this.applyEQPreset('flat');
        document.querySelectorAll('.eq-preset-btn').forEach(btn => {
            btn.classList.remove('active');
            if (btn.dataset.preset === 'flat') btn.classList.add('active');
        });
        
        // Reset time stretch
        const stretchSlider = document.getElementById('stretchSlider');
        if (stretchSlider) {
            stretchSlider.value = 1;
            this.effects.timeStretch.ratio = 1;
            document.getElementById('stretchValue').textContent = '1.00x';
            this.updateStretchDisplay();
        }
        
        document.querySelectorAll('.stretch-mode-btn').forEach(btn => {
            btn.classList.remove('active');
            if (btn.dataset.mode === 'normal') btn.classList.add('active');
        });
        
        // Reset bass enhancer
        const bassPunch = document.getElementById('bassPunch');
        if (bassPunch) bassPunch.checked = false;
        
        const preservePitch = document.getElementById('preservePitch');
        if (preservePitch) preservePitch.checked = true;
        
        const loopStretch = document.getElementById('loopStretch');
        if (loopStretch) loopStretch.checked = false;
        
        // Reset percussion
        document.querySelectorAll('.percussion-preset-btn').forEach(btn => {
            btn.classList.remove('active');
        });
        const percPitchEnv = document.getElementById('percPitchEnv');
        if (percPitchEnv) percPitchEnv.checked = false;
        const percSaturate = document.getElementById('percSaturate');
        if (percSaturate) percSaturate.checked = false;
        this.effects.percussion.pitchEnv = false;
        this.effects.percussion.saturate = false;
        
        // Restart playback if playing
        this.restartPlaybackIfNeeded();
    }
}

// Initialize app
document.addEventListener('DOMContentLoaded', () => {
    window.soundify = new Soundify();
});
