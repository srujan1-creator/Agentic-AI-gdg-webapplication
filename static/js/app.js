/**
 * VibeVoice CX - Core JavaScript Core
 * Integrates Web Speech Recognition, Speech Synthesis, Web Audio Visualisation,
 * and Dynamic Real-Time CRM data-bindings.
 * Designed for GDG Agentic Premier League Hyderabad 2026.
 */

// --- Global App State Management ---
const AppState = {
    isRecording: false,
    isSpeaking: false,
    mode: "concierge", // concierge or commentary
    modelName: "gemini-2.5-flash",
    apiKey: localStorage.getItem("gemini_api_key") || "",
    speechRate: parseFloat(localStorage.getItem("speech_rate")) || 1.0,
    
    // Web Speech API Singletons
    recognition: null,
    synthesis: window.speechSynthesis,
    activeUtterance: null,
    
    // Web Audio visualizer Singletons
    audioContext: null,
    analyser: null,
    dataArray: null,
    animationFrameId: null,
    microphoneStream: null
};

// --- DOM References ---
const DOM = {
    micBtn: document.getElementById("mic-trigger-btn"),
    micStatus: document.getElementById("mic-status-label"),
    chatContainer: document.getElementById("transcripts-chat-container"),
    captionText: document.getElementById("caption-speech-text"),
    commentaryToggle: document.getElementById("commentary-toggle-btn-custom"),
    cricketScoreboard: document.getElementById("cricket-scoreboard"),
    apiKeyInput: document.getElementById("gemini-key-input"),
    keyStatus: document.getElementById("key-status-indicator"),
    modelSelect: document.getElementById("model-select-dropdown"),
    speechRateSlider: document.getElementById("speech-rate-slider"),
    
    // Stats cards
    statAttendees: document.getElementById("stat-total-attendees"),
    statTickets: document.getElementById("stat-total-tickets"),
    statOrders: document.getElementById("stat-total-orders"),
    statSentiment: document.getElementById("stat-avg-sentiment"),
    
    // Sentiment Panel
    sentimentEmoji: document.getElementById("sentiment-emoji-face"),
    sentimentPill: document.getElementById("sentiment-status-pill"),
    sentimentExplanation: document.getElementById("sentiment-explanation-label"),
    sentimentScoreVal: document.getElementById("sentiment-score-value"),
    sentimentScoreFill: document.getElementById("sentiment-score-fill"),
    
    // Tables
    ticketsTable: document.getElementById("tickets-table"),
    ordersTable: document.getElementById("orders-table"),
    attendeesTable: document.getElementById("attendees-table"),
    faqList: document.getElementById("faq-records-list")
};

// --- App Initialisation ---
window.addEventListener("DOMContentLoaded", () => {
    initVoiceSpeechEngine();
    initAmbientOrbAnimation();
    loadSavedSettings();
    initHologramIconListeners();
    
    // Live system clock ticker for phone mockup notch
    updateStatusBarClock();
    setInterval(updateStatusBarClock, 1000);
    
    // Poll stats and lists immediately, then refresh every 3.5 seconds
    refreshDashboardData();
    setInterval(refreshDashboardData, 3500);
});

function updateStatusBarClock() {
    const clock = document.getElementById("notch-time-display");
    const clockUi = document.getElementById("notch-time-display-ui");
    const now = new Date();
    let hours = now.getHours();
    const minutes = now.getMinutes().toString().padStart(2, "0");
    const ampm = hours >= 12 ? "PM" : "AM";
    hours = hours % 12;
    hours = hours ? hours : 12;
    const timeStr = `${hours.toString().padStart(2, "0")}:${minutes} ${ampm}`;
    if (clock) clock.innerText = timeStr;
    if (clockUi) clockUi.innerText = timeStr;
}

// --- Settings Operations ---
function loadSavedSettings() {
    if (AppState.apiKey) {
        DOM.apiKeyInput.value = AppState.apiKey;
        submitApiKeyToBackend(AppState.apiKey, true);
    }
    DOM.modelSelect.value = AppState.modelName;
    DOM.speechRateSlider.value = AppState.speechRate;
    
    DOM.modelSelect.addEventListener("change", (e) => {
        AppState.modelName = e.target.value;
    });
    
    DOM.speechRateSlider.addEventListener("input", (e) => {
        AppState.speechRate = parseFloat(e.target.value);
        localStorage.setItem("speech_rate", AppState.speechRate);
    });
}

function saveGeminiApiKey() {
    const key = DOM.apiKeyInput.value.trim();
    if (!key) {
        alert("Please enter a valid Gemini API Key.");
        return;
    }
    submitApiKeyToBackend(key, false);
}

async function submitApiKeyToBackend(key, isSilent = false) {
    try {
        const res = await fetch("/api/config/key", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ api_key: key })
        });
        const data = await res.json();
        
        if (data.success) {
            AppState.apiKey = key;
            localStorage.setItem("gemini_api_key", key);
            DOM.keyStatus.innerHTML = `<span style="color: var(--sentiment-thrilled); font-weight: 700;">✓ Real Gemini Engine Active</span>`;
        } else {
            throw new Error(data.detail || "Verification failed.");
        }
    } catch (err) {
        console.error("Key config error:", err);
        if (!isSilent) {
            alert(`Key Activation Failed: ${err.message || err}`);
        }
        DOM.keyStatus.innerHTML = `<span style="color: var(--sentiment-frustrated); font-weight: 700;">✗ Fallback rule-engine active</span>`;
    }
}

// --- Tab Navigation Swapping ---
function switchTab(tabId) {
    const navButtons = document.querySelectorAll(".tab-btn");
    navButtons.forEach(btn => btn.classList.remove("active"));
    
    if (tabId === "voice-portal-tab") {
        document.getElementById("nav-btn-voice").classList.add("active");
    } else if (tabId === "ticket-desk-tab") {
        document.getElementById("nav-btn-tickets").classList.add("active");
    } else if (tabId === "db-admin-tab") {
        document.getElementById("nav-btn-admin").classList.add("active");
    } else if (tabId === "settings-tab") {
        document.getElementById("nav-btn-settings").classList.add("active");
    }
    
    const container = document.getElementById("tabs-sliding-container");
    if (container) {
        if (tabId === "voice-portal-tab") {
            container.style.transform = "translateX(0%)";
        } else if (tabId === "ticket-desk-tab") {
            container.style.transform = "translateX(-25%)";
        } else if (tabId === "db-admin-tab") {
            container.style.transform = "translateX(-50%)";
        } else if (tabId === "settings-tab") {
            container.style.transform = "translateX(-75%)";
        }
    }
}

function switchSubTab(subTabId) {
    const subButtons = document.querySelectorAll(".sub-tab-btn");
    subButtons.forEach(btn => btn.classList.remove("active"));
    
    event.currentTarget.classList.add("active");
    
    const slider = document.getElementById("sub-tabs-sliding-container");
    if (!slider) return;
    
    if (subTabId === "sub-tab-tickets") {
        slider.style.transform = "translateY(0px)";
    } else if (subTabId === "sub-tab-orders") {
        slider.style.transform = "translateY(-330px)";
    } else if (subTabId === "sub-tab-attendees") {
        slider.style.transform = "translateY(-660px)";
    }
}

function toggleCommentaryMode() {
    const customToggle = DOM.commentaryToggle;
    if (!customToggle) return;
    
    customToggle.classList.toggle("active");
    const isActive = customToggle.classList.contains("active");
    AppState.mode = isActive ? "commentary" : "concierge";
    
    if (isActive) {
        DOM.cricketScoreboard.classList.add("active");
    } else {
        DOM.cricketScoreboard.classList.remove("active");
    }
}

// --- Collapsible Transcripts Drawer ---
function toggleTranscriptsDrawer() {
    const screen = document.querySelector(".voice-assistant-screen");
    const content = document.getElementById("drawer-content-box");
    const arrow = document.getElementById("drawer-arrow-indicator");
    
    if (content.classList.contains("open")) {
        content.classList.remove("open");
        if (screen) screen.classList.remove("drawer-open");
        arrow.style.transform = "rotate(0deg)";
    } else {
        content.classList.add("open");
        if (screen) screen.classList.add("drawer-open");
        arrow.style.transform = "rotate(180deg)";
    }
}

// --- Audio visualizer: Cosmic Orb Scale Loop ---
function initAmbientOrbAnimation() {
    renderRealtimeAudioWaves();
}

async function startMicrophoneContext() {
    if (AppState.audioContext) return;
    
    try {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        AppState.audioContext = new AudioContextClass();
        
        AppState.microphoneStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const source = AppState.audioContext.createMediaStreamSource(AppState.microphoneStream);
        
        AppState.analyser = AppState.audioContext.createAnalyser();
        AppState.analyser.fftSize = 256;
        source.connect(AppState.analyser);
        
        const bufferLength = AppState.analyser.frequencyBinCount;
        AppState.dataArray = new Uint8Array(bufferLength);
        
        renderRealtimeAudioWaves();
    } catch (err) {
        console.warn("Microphone browser visualizer bypass (non-critical):", err);
    }
}

let orbTime = 0;

function renderRealtimeAudioWaves() {
    const canvas = document.getElementById("plasma-orb-canvas");
    if (!canvas) {
        // Fallback breathing animation using DOM elements if canvas is missing
        const core = document.querySelector(".orb-core");
        const glow = document.querySelector(".orb-glow-layer");
        const rings = document.querySelectorAll(".orb-ring");
        
        function drawFallback() {
            AppState.animationFrameId = requestAnimationFrame(drawFallback);
            let scaleCore = 1.0 + Math.sin(Date.now() / 450) * 0.03;
            let scaleGlow = 1.0 + Math.sin(Date.now() / 450) * 0.05;
            if (core) core.style.transform = `translate(-50%, -50%) scale(${scaleCore})`;
            if (glow) glow.style.transform = `translate(-50%, -50%) scale(${scaleGlow})`;
        }
        drawFallback();
        return;
    }
    
    const ctx = canvas.getContext("2d");
    
    function draw() {
        AppState.animationFrameId = requestAnimationFrame(draw);
        
        let average = 0;
        if (AppState.analyser) {
            AppState.analyser.getByteFrequencyData(AppState.dataArray);
            let sum = 0;
            for (let i = 0; i < AppState.dataArray.length; i++) {
                sum += AppState.dataArray[i];
            }
            average = sum / AppState.dataArray.length;
        }
        
        // Scale factors driven by sound volume
        let scaleMultiplier = 1.0;
        let speedMultiplier = 1.0;
        let waveIntensity = 1.0;
        
        if (AppState.isRecording) {
            scaleMultiplier = 1.05 + (average / 255) * 0.18;
            speedMultiplier = 1.2 + (average / 255) * 2.8;
            waveIntensity = 1.1 + (average / 255) * 2.5;
        } else if (AppState.isSpeaking) {
            scaleMultiplier = 1.02 + (average / 255) * 0.14;
            speedMultiplier = 1.0 + (average / 255) * 1.8;
            waveIntensity = 1.0 + (average / 255) * 1.6;
        } else {
            // Idle breathing
            scaleMultiplier = 1.0 + Math.sin(Date.now() / 450) * 0.025;
            speedMultiplier = 0.7;
            waveIntensity = 0.8;
        }
        
        orbTime += 0.045 * speedMultiplier;
        
        ctx.clearRect(0, 0, 280, 280);
        
        const cx = 140;
        const cy = 140;
        const baseRadius = 66 * scaleMultiplier;
        
        // 1. Atmosphere Purple/Pink Glow behind
        ctx.save();
        const atmosphereGlow = ctx.createRadialGradient(cx, cy, baseRadius * 0.7, cx, cy, baseRadius * 1.7);
        atmosphereGlow.addColorStop(0, "rgba(139, 92, 246, 0.32)"); // Neon purple
        atmosphereGlow.addColorStop(0.5, "rgba(236, 72, 153, 0.15)"); // Pink atmosphere
        atmosphereGlow.addColorStop(1, "rgba(8, 0, 21, 0)");
        ctx.fillStyle = atmosphereGlow;
        ctx.beginPath();
        ctx.arc(cx, cy, baseRadius * 1.75, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        
        // 2. Base Sphere Area Setup (Clipped Tendrils)
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, baseRadius, 0, Math.PI * 2);
        ctx.closePath();
        
        // Fill the sphere base background with a very dark space gradient
        const sphereBg = ctx.createRadialGradient(cx - 5, cy - 5, 5, cx, cy, baseRadius);
        sphereBg.addColorStop(0, "rgba(24, 12, 45, 0.95)");
        sphereBg.addColorStop(1, "rgba(8, 0, 21, 0.98)");
        ctx.fillStyle = sphereBg;
        ctx.fill();
        
        // Clip drawing inside the sphere
        ctx.clip();
        
        // 3. Draw 12 Bezier Energy Tendrils wiggling
        const numTendrils = 12;
        for (let i = 0; i < numTendrils; i++) {
            const baseAngle = (i * Math.PI * 2) / numTendrils + orbTime * 0.06;
            
            // Wobble frequency/amplitude driven by index + time
            const wobbleAngle1 = Math.sin(orbTime * 1.35 + i * 1.7) * 0.32 * waveIntensity;
            const wobbleAngle2 = Math.cos(orbTime * 0.9 - i * 2.3) * 0.42 * waveIntensity;
            
            const targetAngle = baseAngle + wobbleAngle1;
            const ctrlAngle = baseAngle + wobbleAngle2;
            
            // Target is on the boundary
            const tx = cx + baseRadius * Math.cos(targetAngle);
            const ty = cy + baseRadius * Math.sin(targetAngle);
            
            // Control point is halfway out and wobbling
            const ctrlDist = baseRadius * 0.6;
            const ctrlX = cx + ctrlDist * Math.cos(ctrlAngle);
            const ctrlY = cy + ctrlDist * Math.sin(ctrlAngle);
            
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.quadraticCurveTo(ctrlX, ctrlY, tx, ty);
            
            // Stroke styling
            const tendrilGlow = ctx.createLinearGradient(cx, cy, tx, ty);
            tendrilGlow.addColorStop(0, "#FFFFFF"); // Hotspot center
            tendrilGlow.addColorStop(0.2, "rgba(255, 80, 255, 0.95)"); // Pink/Magenta energy
            tendrilGlow.addColorStop(0.75, "rgba(139, 92, 246, 0.7)"); // Violet
            tendrilGlow.addColorStop(1, "rgba(34, 211, 238, 0.1)"); // Fade to cyan/transparent
            
            ctx.strokeStyle = tendrilGlow;
            ctx.lineWidth = (1.6 + Math.sin(orbTime + i * 2.5) * 0.8) * (1.0 + (average / 255) * 0.6);
            
            // Shadow Blur for neon effect inside
            ctx.shadowBlur = 8;
            ctx.shadowColor = "#FF00FF";
            
            ctx.stroke();
        }
        ctx.restore(); // Restore sphere clipping
        
        // 4. Draw the 3D Sphere Glass Cover on top to give realistic sphere volume
        ctx.save();
        const glassCover = ctx.createRadialGradient(cx - baseRadius * 0.28, cy - baseRadius * 0.28, baseRadius * 0.05, cx, cy, baseRadius);
        glassCover.addColorStop(0, "rgba(255, 255, 255, 0.48)"); // Hotspot bright white peak
        glassCover.addColorStop(0.12, "rgba(255, 0, 255, 0.25)"); // Neon magenta glow
        glassCover.addColorStop(0.6, "rgba(139, 92, 246, 0.15)"); // Translucent purple shade
        glassCover.addColorStop(0.88, "rgba(8, 0, 21, 0.65)"); // Dark shading towards edge
        glassCover.addColorStop(1, "rgba(0, 0, 0, 0.95)"); // Sphere black border depth
        
        ctx.fillStyle = glassCover;
        ctx.beginPath();
        ctx.arc(cx, cy, baseRadius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        
        // 5. Draw 3 Golden Orbital Rings wrapping around
        // Tilts: -0.28, 0.42, 0.10 radians
        const ringTilts = [-0.28, 0.42, 0.10];
        const ringRadiiA = [115 * scaleMultiplier, 98 * scaleMultiplier, 126 * scaleMultiplier];
        const ringRadiiB = [25 * scaleMultiplier, 17 * scaleMultiplier, 29 * scaleMultiplier];
        const ringPhase = [orbTime * 0.08, -orbTime * 0.12, orbTime * 0.06]; // Rotate phase of glow over time
        
        for (let r = 0; r < 3; r++) {
            ctx.save();
            
            const tilt = ringTilts[r];
            const ra = ringRadiiA[r];
            const rb = ringRadiiB[r];
            const phase = ringPhase[r];
            
            ctx.shadowBlur = 14;
            ctx.shadowColor = "rgba(245, 158, 11, 0.85)"; // Golden glow
            ctx.lineWidth = 2.0;
            
            // Loop around ellipse and draw segmented lines with gradient opacity
            const segments = 90;
            for (let s = 0; s < segments; s++) {
                const phi1 = (s * Math.PI * 2) / segments;
                const phi2 = ((s + 1) * Math.PI * 2) / segments;
                
                // local ellipse coords
                const lx1 = ra * Math.cos(phi1);
                const ly1 = rb * Math.sin(phi1);
                const lx2 = ra * Math.cos(phi2);
                const ly2 = rb * Math.sin(phi2);
                
                // rotate by tilt
                const rx1 = cx + lx1 * Math.cos(tilt) - ly1 * Math.sin(tilt);
                const ry1 = cy + lx1 * Math.sin(tilt) + ly1 * Math.cos(tilt);
                
                const rx2 = cx + lx2 * Math.cos(tilt) - ly2 * Math.sin(tilt);
                const ry2 = cy + lx2 * Math.sin(tilt) + ly2 * Math.cos(tilt);
                
                // Opacity fades gracefully
                const opacityMultiplier = 0.5 + 0.5 * Math.sin(phi1 + phase);
                
                ctx.beginPath();
                ctx.moveTo(rx1, ry1);
                ctx.lineTo(rx2, ry2);
                
                ctx.strokeStyle = `rgba(245, 158, 11, ${0.85 * opacityMultiplier})`;
                ctx.stroke();
            }
            ctx.restore();
        }
    }
    
    draw();
}

function stopMicrophoneContext() {
    if (AppState.animationFrameId) {
        cancelAnimationFrame(AppState.animationFrameId);
    }
    if (AppState.microphoneStream) {
        AppState.microphoneStream.getTracks().forEach(track => track.stop());
    }
    AppState.audioContext = null;
    AppState.analyser = null;
    initAmbientOrbAnimation();
}

// --- Voice Recognition & Synthesis Engines ---
function initVoiceSpeechEngine() {
    const SpeechRecognitionClass = window.webkitSpeechRecognition || window.SpeechRecognition;
    if (!SpeechRecognitionClass) {
        console.warn("Speech Recognition not supported directly in this browser.");
        DOM.micStatus.innerText = "MIC NOT SUPPORTED";
        return;
    }
    
    AppState.recognition = new SpeechRecognitionClass();
    AppState.recognition.continuous = false;
    AppState.recognition.lang = "en-IN"; // English format suited for India APL events
    AppState.recognition.interimResults = false;
    AppState.recognition.maxAlternatives = 1;
    
    AppState.recognition.onstart = () => {
        AppState.isRecording = true;
        DOM.micBtn.classList.add("listening");
        DOM.micStatus.innerText = "Listening...";
        DOM.micStatus.style.color = "var(--color-secondary)";
        DOM.captionText.innerText = "Listening to your voice command... Speak clearly.";
        startMicrophoneContext();
        
        if (AppState.synthesis.speaking) {
            AppState.synthesis.cancel();
            AppState.isSpeaking = false;
        }
    };
    
    AppState.recognition.onerror = (e) => {
        console.error("Speech Recognition Error:", e);
        stopSpeechRecording();
    };
    
    AppState.recognition.onend = () => {
        stopSpeechRecording();
    };
    
    AppState.recognition.onresult = (event) => {
        const transcript = event.results[0][0].transcript;
        appendChatBubble("user", transcript);
        sendSpeechToAgent(transcript);
    };
}

function toggleSpeechRecording() {
    if (AppState.isRecording) {
        AppState.recognition.stop();
    } else {
        try {
            AppState.recognition.start();
        } catch (e) {
            console.error("Error starting speech recording:", e);
        }
    }
}

function stopSpeechRecording() {
    AppState.isRecording = false;
    DOM.micBtn.classList.remove("listening");
    DOM.micStatus.innerText = "TAP MIC TO CONNECT";
    DOM.micStatus.style.color = "var(--color-secondary)";
    stopMicrophoneContext();
}

// --- Conversational Flow Coordinator ---
async function sendSpeechToAgent(transcript) {
    try {
        DOM.micStatus.innerText = "Analyzing...";
        DOM.micStatus.style.color = "var(--color-gold)";
        DOM.micBtn.classList.add("speaking");
        DOM.captionText.innerText = `Analyzing: "${transcript}"`;
        
        const response = await fetch("/api/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                transcript: transcript,
                mode: AppState.mode,
                model_name: AppState.modelName
            })
        });
        
        const payload = await response.json();
        
        DOM.micBtn.classList.remove("speaking");
        DOM.micStatus.innerText = "TAP MIC TO CONNECT";
        DOM.micStatus.style.color = "var(--color-secondary)";
        
        if (payload.success) {
            const data = payload.data;
            appendChatBubble("agent", data.response_text);
            DOM.captionText.innerText = data.response_text;
            triggerSpeechSynthesis(data.response_text);
            updateSentimentDial(data.sentiment, data.sentiment_score, data.urgency);
            
            // Auto-launch the glowing ticket pass badge if newly registered via Voice!
            if (data.action_taken === "register_attendee" && data.action_details && data.action_details.success) {
                const attendee = data.action_details.data;
                setTimeout(() => {
                    generateTicketPass(attendee.name, attendee.company, attendee.role, attendee.id);
                }, 1600);
            }
            
            refreshDashboardData(); // Refreshes CRM data live
        } else {
            throw new Error(payload.detail || "Agent reasoning error.");
        }
    } catch (err) {
        console.error("Agent processing error:", err);
        appendChatBubble("agent", "Communication error with Gemini cloud engine. Falling back.");
        DOM.micBtn.classList.remove("speaking");
        DOM.micStatus.innerText = "TAP MIC TO CONNECT";
    }
}

function triggerQuickQuery(text) {
    appendChatBubble("user", text);
    sendSpeechToAgent(text);
}

// --- Browser Speech Synthesis (Text to Speech) ---
function triggerSpeechSynthesis(text) {
    if (!AppState.synthesis) return;
    
    if (AppState.synthesis.speaking) {
        AppState.synthesis.cancel();
    }
    
    AppState.activeUtterance = new SpeechSynthesisUtterance(text);
    AppState.activeUtterance.rate = AppState.speechRate;
    AppState.activeUtterance.pitch = AppState.mode === "commentary" ? 1.2 : 1.05;
    
    const voices = AppState.synthesis.getVoices();
    const englishVoice = voices.find(v => v.lang.includes("en-IN") || v.lang.includes("en-US"));
    if (englishVoice) {
        AppState.activeUtterance.voice = englishVoice;
    }
    
    AppState.activeUtterance.onstart = () => {
        AppState.isSpeaking = true;
        DOM.micBtn.classList.add("speaking");
        DOM.micStatus.innerText = "Agent Speaking...";
        DOM.micStatus.style.color = "var(--color-primary)";
        startMicrophoneContext(); // Activates breathing animations during speak
    };
    
    AppState.activeUtterance.onend = () => {
        AppState.isSpeaking = false;
        DOM.micBtn.classList.remove("speaking");
        DOM.micStatus.innerText = "TAP MIC TO CONNECT";
        DOM.micStatus.style.color = "var(--color-secondary)";
        stopMicrophoneContext();
    };
    
    AppState.activeUtterance.onerror = () => {
        AppState.isSpeaking = false;
        DOM.micBtn.classList.remove("speaking");
        DOM.micStatus.innerText = "TAP MIC TO CONNECT";
        stopMicrophoneContext();
    };
    
    AppState.synthesis.speak(AppState.activeUtterance);
}

function stopSpeechSynthesis() {
    if (AppState.synthesis) {
        AppState.synthesis.cancel();
        AppState.isSpeaking = false;
        DOM.micBtn.classList.remove("speaking");
        DOM.micStatus.innerText = "TAP MIC TO CONNECT";
        DOM.micStatus.style.color = "var(--color-secondary)";
        stopMicrophoneContext();
    }
}

// --- DOM Rendering UI Helpers ---
function appendChatBubble(role, content) {
    const bubble = document.createElement("div");
    bubble.className = `bubble ${role}-bubble`;
    
    const meta = document.createElement("div");
    meta.className = "bubble-meta";
    meta.innerText = role === "user" ? "You (Spoken)" : AppState.mode === "commentary" ? "APL Commentator Harsha" : "VibeVoice Concierge";
    
    const textNode = document.createTextNode(content);
    
    bubble.appendChild(meta);
    bubble.appendChild(textNode);
    
    DOM.chatContainer.appendChild(bubble);
    DOM.chatContainer.scrollTop = DOM.chatContainer.scrollHeight;
}

function updateSentimentDial(sentiment, score, urgency) {
    let emoji = "😐";
    let pillClass = "neutral";
    
    if (sentiment === "Thrilled") {
        emoji = "🤩";
        pillClass = "thrilled";
        DOM.sentimentExplanation.innerText = "Attendee is highly delighted, demonstrating premium customer satisfaction!";
    } else if (sentiment === "Frustrated") {
        emoji = "😡";
        pillClass = "frustrated";
        DOM.sentimentExplanation.innerText = `Critically urgent! High priority ticket logged automatically for organizer intervention.`;
    } else {
        DOM.sentimentExplanation.innerText = "Conversational metrics indicate standard neutral check-in flow.";
    }
    
    DOM.sentimentEmoji.innerText = emoji;
    DOM.sentimentPill.innerText = sentiment;
    DOM.sentimentPill.className = `sentiment-status-pill ${pillClass}`;
    DOM.sentimentScoreVal.innerText = `${score.toFixed(1)} / 5.0`;
    DOM.sentimentScoreFill.style.width = `${(score / 5.0) * 100}%`;
}

// --- Live Database CRUD & Dashboard Polling ---
async function refreshDashboardData() {
    try {
        const statsRes = await fetch("/api/dashboard/stats");
        const statsData = await statsRes.json();
        
        if (statsData.success) {
            const stats = statsData.stats;
            DOM.statAttendees.innerText = stats.total_attendees;
            DOM.statTickets.innerText = stats.total_tickets;
            DOM.statOrders.innerText = stats.total_orders;
            DOM.statSentiment.innerText = stats.avg_sentiment.toFixed(1);
        }
        
        const ticketsRes = await fetch("/api/tickets");
        const ticketsList = await ticketsRes.json();
        renderTicketsTable(ticketsList);
        
        const ordersRes = await fetch("/api/orders");
        const ordersList = await ordersRes.json();
        renderOrdersTable(ordersList);
        
        const attendeesRes = await fetch("/api/attendees");
        const attendeesList = await attendeesRes.json();
        renderAttendeesTable(attendeesList);
        
        const faqsRes = await fetch("/api/faqs");
        const faqsList = await faqsRes.json();
        renderFAQAdminList(faqsList);
        
        // Sync the floating 3D hologram cards
        syncHologramData();
        
    } catch (err) {
        console.error("Error polling dashboard statistics:", err);
    }
}

function renderTicketsTable(tickets) {
    if (tickets.length === 0) {
        DOM.ticketsTable.querySelector("tbody").innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--text-muted);">No complaints logged yet.</td></tr>`;
        return;
    }
    
    let html = "";
    tickets.forEach(t => {
        const actionBtn = t.status === "Open" 
            ? `<button class="action-btn-pill" onclick="resolveTicket(${t.id})">Mark Resolved</button>` 
            : `<span style="color: var(--sentiment-thrilled); font-weight:700;">Resolved</span>`;
            
        html += `
            <tr>
                <td>#${t.id}</td>
                <td style="font-weight: 600;">${t.description}</td>
                <td><span class="status-badge ${t.priority.toLowerCase()}">${t.priority}</span></td>
                <td><span class="status-badge ${t.status.toLowerCase()}">${t.status}</span></td>
                <td><span style="color: var(--color-secondary);">${t.location}</span></td>
                <td>
                    <div style="display:flex; align-items:center; gap:0.5rem;">
                        ${actionBtn}
                        <button class="action-btn-icon" onclick="deleteTicket(${t.id})">🗑</button>
                    </div>
                </td>
            </tr>
        `;
    });
    DOM.ticketsTable.querySelector("tbody").innerHTML = html;
}

function renderOrdersTable(orders) {
    if (orders.length === 0) {
        DOM.ordersTable.querySelector("tbody").innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--text-muted);">No refreshment orders placed.</td></tr>`;
        return;
    }
    
    let html = "";
    orders.forEach(o => {
        const actionBtn = o.status === "Pending" 
            ? `<button class="action-btn-pill success-pill" onclick="deliverOrder(${o.id})">Deliver Item</button>` 
            : `<span style="color: var(--sentiment-thrilled); font-weight:700;">Delivered</span>`;
            
        html += `
            <tr>
                <td>#${o.id}</td>
                <td style="font-weight: 600; color: var(--color-gold);">${o.item_name}</td>
                <td>x${o.quantity}</td>
                <td><span style="color: var(--color-secondary);">${o.location}</span></td>
                <td><span class="status-badge ${o.status.toLowerCase()}">${o.status}</span></td>
                <td>
                    <div style="display:flex; align-items:center; gap:0.5rem;">
                        ${actionBtn}
                        <button class="action-btn-icon" onclick="deleteOrder(${o.id})">🗑</button>
                    </div>
                </td>
            </tr>
        `;
    });
    DOM.ordersTable.querySelector("tbody").innerHTML = html;
}

function renderAttendeesTable(attendees) {
    if (attendees.length === 0) {
        DOM.attendeesTable.querySelector("tbody").innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--text-muted);">No attendees registered yet.</td></tr>`;
        return;
    }
    
    let html = "";
    attendees.forEach(a => {
        html += `
            <tr>
                <td>#${a.id}</td>
                <td style="font-weight: 700;">${a.name}</td>
                <td>${a.email}</td>
                <td>${a.company || "Google"}</td>
                <td><span class="status-badge neutral">${a.role || "Developer"}</span></td>
                <td>
                    <div style="display:flex; align-items:center; gap:0.5rem; justify-content:space-between;">
                        <span>${new Date(a.registered_at).toLocaleDateString()}</span>
                        <div style="display:flex; align-items:center; gap:0.3rem;">
                            <button class="action-btn-pill success-pill" onclick="generateTicketPass('${a.name}', '${a.company || "Google"}', '${a.role || "Developer"}', ${a.id})" style="font-size:0.68rem; padding: 0.15rem 0.5rem;">🎫 Pass</button>
                            <button class="action-btn-icon" onclick="deleteAttendee(${a.id})" title="Delete registration">🗑</button>
                        </div>
                    </div>
                </td>
            </tr>
        `;
    });
    DOM.attendeesTable.querySelector("tbody").innerHTML = html;
}

function renderFAQAdminList(faqs) {
    if (faqs.length === 0) {
        DOM.faqList.innerHTML = `<div style="text-align: center; color: var(--text-muted); font-size: 0.85rem;">No active FAQs seeded.</div>`;
        return;
    }
    
    let html = "";
    faqs.forEach(f => {
        html += `
            <div class="faq-card-item">
                <div style="flex-grow:1;">
                    <div class="faq-q">Q: ${f.question}</div>
                    <div class="faq-a">A: ${f.answer}</div>
                </div>
                <button class="action-btn-icon" onclick="deleteFAQ(${f.id})">🗑</button>
            </div>
        `;
    });
    DOM.faqList.innerHTML = html;
}

// --- Action Triggers API Handlers (REST DB Operations) ---

async function resolveTicket(id) {
    try {
        const res = await fetch(`/api/tickets/${id}/resolve`, { method: "PUT" });
        if (res.ok) refreshDashboardData();
    } catch (err) { console.error(err); }
}

async function deleteTicket(id) {
    if (!confirm("Are you sure you want to delete this ticket?")) return;
    try {
        const res = await fetch(`/api/tickets/${id}`, { method: "DELETE" });
        if (res.ok) refreshDashboardData();
    } catch (err) { console.error(err); }
}

async function deliverOrder(id) {
    try {
        const res = await fetch(`/api/orders/${id}/deliver`, { method: "PUT" });
        if (res.ok) refreshDashboardData();
    } catch (err) { console.error(err); }
}

async function deleteOrder(id) {
    if (!confirm("Are you sure you want to cancel this order?")) return;
    try {
        const res = await fetch(`/api/orders/${id}`, { method: "DELETE" });
        if (res.ok) refreshDashboardData();
    } catch (err) { console.error(err); }
}

async function deleteAttendee(id) {
    if (!confirm("Are you sure you want to delete this attendee registration?")) return;
    try {
        const res = await fetch(`/api/attendees/${id}`, { method: "DELETE" });
        if (res.ok) refreshDashboardData();
    } catch (err) { console.error(err); }
}

async function deleteFAQ(id) {
    try {
        const res = await fetch(`/api/faqs/${id}`, { method: "DELETE" });
        if (res.ok) refreshDashboardData();
    } catch (err) { console.error(err); }
}

async function addCustomFAQ(event) {
    event.preventDefault();
    const qInput = document.getElementById("faq-question");
    const aInput = document.getElementById("faq-answer");
    
    const question = qInput.value.trim();
    const answer = aInput.value.trim();
    
    if (!question || !answer) return;
    
    try {
        const res = await fetch("/api/faqs", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ question, answer })
        });
        
        if (res.ok) {
            qInput.value = "";
            aInput.value = "";
            refreshDashboardData();
            alert("Custom FAQ seeded successfully! The Voice Agent can now reference it.");
        } else {
            const data = await res.json();
            alert(`Error: ${data.detail || "Failed to create FAQ."}`);
        }
    } catch (err) {
        console.error(err);
    }
}

// --- Dynamic digital Ticket pass generator modal overlays ---
function generateTicketPass(name, company, role, id) {
    const modal = document.getElementById("ticket-modal");
    if (!modal) return;
    
    document.getElementById("ticket-pass-name").innerText = name;
    document.getElementById("ticket-pass-company").innerText = `${company || "Google"} • ${role || "Developer"}`;
    document.getElementById("ticket-pass-id").innerText = `PASS #APL-${id.toString().padStart(5, '0')}`;
    
    const badge = document.getElementById("ticket-pass-badge");
    if (!badge) return;
    
    const lowerRole = (role || "").toLowerCase();
    if (lowerRole.includes("gde") || lowerRole.includes("expert")) {
        badge.innerText = "GDE ACCESS";
        badge.style.borderColor = "var(--neon-gold)";
        badge.style.color = "var(--neon-gold)";
        badge.style.background = "rgba(245, 158, 11, 0.12)";
    } else if (lowerRole.includes("hacker") || lowerRole.includes("team") || lowerRole.includes("squad")) {
        badge.innerText = "HACKER SQUAD";
        badge.style.borderColor = "var(--neon-pink)";
        badge.style.color = "var(--neon-pink)";
        badge.style.background = "rgba(236, 72, 153, 0.12)";
    } else {
        badge.innerText = "DEVELOPER PASS";
        badge.style.borderColor = "var(--neon-cyan)";
        badge.style.color = "var(--neon-cyan)";
        badge.style.background = "rgba(34, 211, 238, 0.12)";
    }
    
    modal.style.display = "flex";
}

function closeTicketModal() {
    const modal = document.getElementById("ticket-modal");
    if (modal) modal.style.display = "none";
}

// --- Visual Ticket Desk Operations ---

async function bookVisualTicket(event) {
    event.preventDefault();
    const nameInput = document.getElementById("book-name");
    const emailInput = document.getElementById("book-email");
    const companyInput = document.getElementById("book-company");
    const roleSelect = document.getElementById("book-role");
    
    const name = nameInput.value.trim();
    const email = emailInput.value.trim();
    const company = companyInput.value.trim() || "Google";
    const role = roleSelect.value;
    
    if (!name || !email) return;
    
    try {
        const response = await fetch("/api/attendees", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name, email, company, role })
        });
        
        if (response.ok) {
            const attendee = await response.json();
            // Clear inputs
            nameInput.value = "";
            emailInput.value = "";
            companyInput.value = "";
            
            // Pop the ticket modal instantly
            generateTicketPass(attendee.name, attendee.company, attendee.role, attendee.id);
            
            // Refresh counts and attendees table
            refreshDashboardData();
        } else {
            const data = await response.json();
            alert(`Booking Failed: ${data.detail || "This email is already registered."}`);
        }
    } catch (err) {
        console.error("Booking error:", err);
        alert("Network communication error registering attendee.");
    }
}

async function retrieveVisualTicket(event) {
    event.preventDefault();
    const emailInput = document.getElementById("retrieve-email");
    const statusMsg = document.getElementById("retrieve-status-message");
    const email = emailInput.value.trim();
    
    if (!email) return;
    
    statusMsg.innerText = "Searching registration...";
    statusMsg.style.color = "var(--neon-gold)";
    
    try {
        const response = await fetch("/api/attendees");
        if (response.ok) {
            const attendees = await response.json();
            // Search case-insensitively
            const found = attendees.find(a => a.email.toLowerCase() === email.toLowerCase());
            
            if (found) {
                statusMsg.innerText = "Pass found! Displaying ticket...";
                statusMsg.style.color = "var(--color-thrilled)";
                emailInput.value = "";
                
                setTimeout(() => {
                    statusMsg.innerText = "";
                    generateTicketPass(found.name, found.company || "Google", found.role || "Developer", found.id);
                }, 800);
            } else {
                statusMsg.innerText = "No pass found for this email. Please book below!";
                statusMsg.style.color = "var(--color-frustrated)";
            }
        } else {
            statusMsg.innerText = "Error querying tickets database.";
            statusMsg.style.color = "var(--color-frustrated)";
        }
    } catch (err) {
        console.error("Retrieval error:", err);
        statusMsg.innerText = "Network error. Please try again.";
        statusMsg.style.color = "var(--color-frustrated)";
    }
}

// --- 3D Hologram Isometric System Operations ---

function toggleIsometric3D() {
    const section = document.getElementById("hologram-viewport-section");
    const btn = document.getElementById("nav-btn-3d");
    if (!section || !btn) return;
    
    section.classList.toggle("mode-3d");
    const isActive = section.classList.contains("mode-3d");
    
    if (isActive) {
        btn.innerText = "✨ Flat View";
        btn.style.background = "rgba(6, 182, 212, 0.15)";
        btn.style.borderColor = "rgba(6, 182, 212, 0.4)";
        btn.style.color = "var(--neon-cyan)";
        
        triggerSpeechSynthesis("Holographic 3-D engine activated! Hover over the floating cards to inspect live database analytics.");
        syncHologramData();
    } else {
        btn.innerText = "✨ 3D Hologram";
        btn.style.background = "rgba(236, 72, 153, 0.12)";
        btn.style.borderColor = "rgba(236, 72, 153, 0.35)";
        btn.style.color = "var(--neon-pink)";
    }
}

async function syncHologramData() {
    try {
        // 1. Fetch and Sync Attendees Profile (Pink Card & Right Phone Feed)
        const attRes = await fetch("/api/attendees");
        let attendeesList = [];
        if (attRes.ok) {
            const attendees = await attRes.json();
            attendeesList = attendees;
            if (attendees && attendees.length > 0) {
                const latest = attendees[0]; // attendees are sorted descending
                document.getElementById("holo-user-name").innerText = latest.name;
                document.getElementById("holo-user-company").innerText = latest.company || "GDG Hyderabad";
                document.getElementById("holo-user-role").innerText = latest.role || "Developer";
            } else {
                document.getElementById("holo-user-name").innerText = "No Registered Guests";
                document.getElementById("holo-user-company").innerText = "GDG Hyderabad";
                document.getElementById("holo-user-role").innerText = "APL Guest";
            }
        }
        
        // 2. Fetch and Sync Sentiment Sparkline (Red Card) & Right Phone Metrics
        const statsRes = await fetch("/api/dashboard/stats");
        let activeOrdersCount = 0;
        let avgCSATScore = "3.0";
        if (statsRes.ok) {
            const data = await statsRes.json();
            if (data.success) {
                const stats = data.stats;
                const scoreStr = stats.avg_sentiment.toFixed(1);
                avgCSATScore = scoreStr;
                
                // Get latest call log sentiment text
                let latestSentiment = "Neutral";
                if (data.recent_calls && data.recent_calls.length > 0) {
                    latestSentiment = data.recent_calls[0].sentiment || "Neutral";
                }
                
                document.getElementById("holo-sentiment-val").innerText = latestSentiment;
                
                const scoreLabel = document.getElementById("holo-sentiment-score");
                scoreLabel.innerText = `★ ${scoreStr}`;
                if (latestSentiment === "Thrilled") {
                    scoreLabel.style.color = "#10B981"; // green
                } else if (latestSentiment === "Frustrated") {
                    scoreLabel.style.color = "#EF4444"; // red
                } else {
                    scoreLabel.style.color = "#3B82F6"; // blue
                }
                
                // 3. Sync Active Service Orders (Blue Card)
                const ordersCount = stats.total_orders;
                activeOrdersCount = ordersCount;
                document.getElementById("holo-orders-val").innerText = `${ordersCount} Order${ordersCount !== 1 ? 's' : ''}`;
                document.getElementById("holo-orders-badge").innerText = stats.pending_orders > 0 ? "Pending" : "Active";
            }
        }

        // 4. Update the New Tilted Right Phone (UI Live CRM Screen) dynamically!
        const uiCSATLabel = document.getElementById("ui-phone-csat");
        const uiOrdersLabel = document.getElementById("ui-phone-orders");
        if (uiCSATLabel) uiCSATLabel.innerText = `${avgCSATScore} / 5.0`;
        if (uiOrdersLabel) uiOrdersLabel.innerText = `${activeOrdersCount} Order${activeOrdersCount !== 1 ? 's' : ''}`;

        // Sync attendees feed inside right phone
        const uiAttendeesFeed = document.getElementById("ui-phone-attendees-feed");
        if (uiAttendeesFeed) {
            if (attendeesList && attendeesList.length > 0) {
                let html = "";
                // Render top 3 latest registered attendees
                const limit = Math.min(3, attendeesList.length);
                for (let i = 0; i < limit; i++) {
                    const a = attendeesList[i];
                    html += `
                        <div class="mini-feed-item" style="display: flex; align-items: center; gap: 0.4rem; background: rgba(0,0,0,0.3); padding: 0.35rem 0.5rem; border-radius: 10px; border: 1px solid rgba(255,255,255,0.03); animation: barPulse 2s infinite alternate ease-in-out;">
                            <span style="font-size: 0.75rem;">👤</span>
                            <div style="flex-grow: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                                <div style="font-size: 0.68rem; font-weight: 700; color: #fff; text-overflow: ellipsis; overflow: hidden; white-space: nowrap;">${a.name}</div>
                                <div style="font-size: 0.55rem; color: var(--text-muted); text-overflow: ellipsis; overflow: hidden; white-space: nowrap;">${a.company || 'GDG Hyderabad'} • ${a.role || 'Guest'}</div>
                            </div>
                        </div>
                    `;
                }
                uiAttendeesFeed.innerHTML = html;
            } else {
                uiAttendeesFeed.innerHTML = `
                    <div class="mini-feed-item" style="display: flex; align-items: center; gap: 0.4rem; background: rgba(0,0,0,0.3); padding: 0.35rem 0.5rem; border-radius: 10px; border: 1px solid rgba(255,255,255,0.03);">
                        <span style="font-size: 0.75rem;">👤</span>
                        <div style="flex-grow: 1;">
                            <div style="font-size: 0.68rem; font-weight: 700; color: #fff;">No Guests Yet</div>
                            <div style="font-size: 0.58rem; color: var(--text-muted);">Waiting for check-in</div>
                        </div>
                    </div>
                `;
            }
        }

        // Sync support tickets feed inside right phone
        const uiTicketsFeed = document.getElementById("ui-phone-tickets-feed");
        if (uiTicketsFeed) {
            const tickRes = await fetch("/api/tickets");
            if (tickRes.ok) {
                const tickets = await tickRes.json();
                // Filter open tickets
                const openTickets = tickets.filter(t => t.status === "Open");
                if (openTickets && openTickets.length > 0) {
                    let html = "";
                    // Render top 2 open complaints
                    const limit = Math.min(2, openTickets.length);
                    for (let i = 0; i < limit; i++) {
                        const t = openTickets[i];
                        html += `
                            <div class="mini-feed-item" style="display: flex; align-items: center; gap: 0.4rem; background: rgba(0,0,0,0.3); padding: 0.35rem 0.5rem; border-radius: 10px; border: 1px solid rgba(255,255,255,0.03);">
                                <span style="color: ${t.priority === 'High' ? '#EF4444' : '#F59E0B'}; font-size: 0.75rem;">⚠️</span>
                                <div style="flex-grow: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                                    <div style="font-size: 0.68rem; font-weight: 700; color: #fff; text-overflow: ellipsis; overflow: hidden; white-space: nowrap;">${t.description}</div>
                                    <div style="font-size: 0.55rem; color: var(--text-muted); text-overflow: ellipsis; overflow: hidden; white-space: nowrap;">${t.priority} Priority • seat ${t.location || 'Hall'}</div>
                                </div>
                            </div>
                        `;
                    }
                    uiTicketsFeed.innerHTML = html;
                } else {
                    uiTicketsFeed.innerHTML = `
                        <div class="mini-feed-item" style="display: flex; align-items: center; gap: 0.4rem; background: rgba(0,0,0,0.3); padding: 0.35rem 0.5rem; border-radius: 10px; border: 1px solid rgba(255,255,255,0.03);">
                            <span style="color: var(--neon-cyan); font-size: 0.75rem;">✔️</span>
                            <div style="flex-grow: 1;">
                                <div style="font-size: 0.68rem; font-weight: 700; color: #fff;">System Idle</div>
                                <div style="font-size: 0.58rem; color: var(--text-muted);">All tickets resolved</div>
                            </div>
                        </div>
                    `;
                }
            }
        }

    } catch (err) {
        console.error("Error syncing hologram visual data:", err);
    }
}

// --- Floating Hologram Icons Interactions ---
function initHologramIconListeners() {
    const power = document.getElementById("holo-icon-power");
    const mic = document.getElementById("holo-icon-mic");
    const search = document.getElementById("holo-icon-search");
    const setting = document.getElementById("holo-icon-setting");
    
    if (power) {
        power.addEventListener("click", () => {
            triggerSpeechSynthesis("System power is fully operational! The local SQLite database is active and pre-seeded with event schedules, FAQs, and refreshment items.");
            showFeedbackToast("System Status: 100% Operational");
        });
    }
    
    if (mic) {
        mic.addEventListener("click", () => {
            toggleSpeechRecording();
        });
    }
    
    if (search) {
        search.addEventListener("click", () => {
            triggerSpeechSynthesis("Opening event Ticket Desk. Enter your email in the search field to retrieve your digital entry pass.");
            setTimeout(() => {
                switchTab('ticket-desk-tab');
                toggleIsometric3D(); // Exit 3D to show Flat view
            }, 800);
        });
    }
    
    if (setting) {
        setting.addEventListener("click", () => {
            triggerSpeechSynthesis("Redirecting to settings. Here you can paste your Gemini key to activate advanced AI reasoning.");
            setTimeout(() => {
                switchTab('settings-tab');
                toggleIsometric3D(); // Exit 3D to show Flat view
            }, 800);
        });
    }
}

function showFeedbackToast(msg) {
    let toast = document.getElementById("luxury-toast");
    if (!toast) {
        toast = document.createElement("div");
        toast.id = "luxury-toast";
        toast.style.cssText = `
            position: fixed;
            bottom: 30px;
            right: 30px;
            background: rgba(13, 8, 22, 0.85);
            backdrop-filter: blur(15px);
            border: 1px solid rgba(255, 255, 255, 0.1);
            color: #fff;
            padding: 0.75rem 1.5rem;
            border-radius: 12px;
            font-family: 'Plus Jakarta Sans', sans-serif;
            font-size: 0.85rem;
            font-weight: 700;
            box-shadow: 0 0 30px rgba(139, 92, 246, 0.25);
            z-index: 100000;
            opacity: 0;
            transform: translateY(20px);
            transition: all 0.4s ease;
        `;
        document.body.appendChild(toast);
    }
    toast.innerText = msg;
    toast.style.opacity = "1";
    toast.style.transform = "translateY(0)";
    setTimeout(() => {
        toast.style.opacity = "0";
        toast.style.transform = "translateY(20px)";
    }, 3000);
}

