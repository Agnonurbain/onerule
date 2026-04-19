// game.js - OneRule Neon Runner - Main Game Engine
console.log("[OneRule] Initializing game...");

// ============= CONFIGURATION =============
const GameConfig = {
    version: '1.0.0',
    targetFPS: 60,
    maxParticles: 30,
    objectPoolSize: 20,
    adConfig: { enabled: true, testMode: true },
    iapConfig: { availableThemes: ['default', 'ghost', 'inverted', 'wave'] },
    haptics: { enabled: true, lightTap: 10, collision: [50, 30, 50], laneSwitch: 20 }
};

// ============= DAILY RULES =============
const dailyRules = [
    { id: "normal", name: "Standard", description: "Pas de modification. Testez vos réflexes.", modifiers: { visualMode: 'default', invertControls: false, reverseGravity: false, maxJumps: -1, speedMultiplier: 1.0 } },
    { id: "mirror", name: "Miroir", description: "Gauche ↔ Droite inversés.", modifiers: { visualMode: 'default', invertControls: true } },
    { id: "antigrav", name: "Apesanteur", description: "La gravité est inversée. Tombez vers le haut !", modifiers: { visualMode: 'default', reverseGravity: true } },
    { id: "heavy", name: "Bottes de Plomb", description: "Sauts réduits de 50%.", modifiers: { visualMode: 'default', jumpHeightMultiplier: 0.5 } },
    { id: "spring", name: "Ressorts", description: "Sauts 2x plus hauts.", modifiers: { visualMode: 'default', jumpHeightMultiplier: 2.0 } },
    { id: "one_jump", name: "Cœur en un Saut", description: "1 seul saut autorisé par partie.", modifiers: { visualMode: 'default', maxJumps: 1 } },
    { id: "speed_freak", name: "Vitesse Folle", description: "Tout va 50% plus vite.", modifiers: { visualMode: 'default', speedMultiplier: 1.5 } },
    { id: "slow_mo", name: "Bullet Time", description: "Vitesse réduite à 70%.", modifiers: { visualMode: 'default', speedMultiplier: 0.7, scoreMultiplier: 0.7 } },
    { id: "shrink", name: "Vision Étroite", description: "Les bords de l'écran se referment.", modifiers: { visualMode: 'default', screenShrinkRate: 0.005 } },
    { id: "ghost", name: "Obstacles Fantômes", description: "30% des obstacles sont semi-transparents.", modifiers: { visualMode: 'ghost' } },
    { id: "chaos_lane", name: "Lanes Errantes", description: "Les voies changent toutes les 10s.", modifiers: { visualMode: 'default', laneBehavior: 'shifting' } },
    { id: "dense", name: "Pluie d'Obstacles", description: "Densité de spawn doublée.", modifiers: { visualMode: 'default', obstacleDensity: 2.0 } },
    { id: "perfect", name: "Près du But", description: "Bonus +2 pour les frôlements.", modifiers: { visualMode: 'default', perfectBonus: true } },
    { id: "time_attack", name: "Chrono", description: "Survivez 45 secondes.", modifiers: { visualMode: 'default', timeLimitSec: 45 } },
    { id: "collector", name: "Chasseur d'Orbes", description: "Collectez 3 orbes.", modifiers: { visualMode: 'default', requireCollectibles: 3 } },
    { id: "slippery", name: "Glissade", description: "Inertie dans les changements de voie.", modifiers: { visualMode: 'default', laneBehavior: 'inertial' } },
    { id: "delay", name: "Décalage", description: "200ms de latence.", modifiers: { visualMode: 'default', inputDelayMs: 200 } },
    { id: "wave", name: "Vagues", description: "Trajectoire sinusoïdale.", modifiers: { visualMode: 'wave' } },
    { id: "risk", name: "Double ou Rien", description: "Score x2, obstacles +60%.", modifiers: { visualMode: 'default', scoreMultiplier: 2.0, obstacleDensity: 1.6 } },
    { id: "invert_color", name: "Négatif", description: "Couleurs inversées.", modifiers: { visualMode: 'inverted' } }
];

function getDailyRule() {
    const dayOfYear = Math.floor((new Date() - new Date(new Date().getFullYear(), 0, 0)) / (1000 * 60 * 60 * 24));
    return dailyRules[dayOfYear % dailyRules.length];
}

// ============= GAME STATE =============
const GameState = {
    MENU: 'menu',
    SPLASH: 'splash',
    PLAYING: 'playing',
    GAME_OVER: 'gameover'
};

// ============= UI MANAGER =============
class UIManager {
    constructor() {
        this.currentState = GameState.MENU;
        this.elements = {};
        this.game = null;
        this.score = 0;
        this.bestScore = parseInt(localStorage.getItem('oneRule_bestScore') || '0');
        this.activeRule = dailyRules[0];
        this.sessionTracker = { start: null };
        this.adCount = parseInt(localStorage.getItem('oneRule_adCount') || '0');
        this.maxAds = 3;
        
        this.cacheElements();
        this.bindEvents();
        this.updateTheme('default');
        
        console.log("[UI] UIManager initialized");
    }
    
    cacheElements() {
        ['main-menu', 'hud', 'rule-splash', 'game-over', 'leaderboard-panel', 'settings-panel', 
         'toast', 'score-value', 'rule-name', 'rule-tooltip', 'hint-text', 
         'final-score', 'best-score-display', 'splash-rule-name', 'splash-rule-desc']
            .forEach(id => { this.elements[id] = document.getElementById(id); });
    }
    
    bindEvents() {
        document.querySelectorAll('[data-action]').forEach(el => {
            el.addEventListener('click', (e) => this.handleAction(el.dataset.action));
            el.addEventListener('touchstart', () => el.style.transform = 'scale(0.95)');
            el.addEventListener('touchend', () => el.style.transform = 'scale(1)');
        });
        
        this.elements['rule-indicator']?.addEventListener('click', () => this.toggleTooltip());
        
        // Haptics toggle
        document.getElementById('haptics-toggle')?.addEventListener('change', (e) => {
            GameConfig.haptics.enabled = e.target.checked;
        });
    }
    
    handleAction(action) {
        console.log("[UI] Action:", action);
        const actions = {
            'play': () => this.startGame(),
            'today-rule': () => this.showRuleInfo(),
            'leaderboard': () => this.showPanel('leaderboard'),
            'settings': () => this.showPanel('settings'),
            'close-leaderboard': () => this.hidePanel('leaderboard'),
            'close-settings': () => this.hidePanel('settings'),
            'play-again': () => this.restartGame(),
            'share': () => this.shareScore(),
            'continue-ad': () => this.showRewardedAd(),
            'menu': () => this.returnToMenu(),
            'restore-purchases': () => this.showToast('Achats restaurés !')
        };
        if (actions[action]) actions[action]();
    }
    
    startGame() {
        this.activeRule = getDailyRule();
        this.updateTheme(this.activeRule.modifiers.visualMode || 'default');
        this.setState(GameState.SPLASH);
        this.showRuleSplash();
        
        setTimeout(() => {
            this.setState(GameState.PLAYING);
            this.elements['hud'].style.display = 'block';
            this.elements['main-menu'].classList.add('hidden');
            this.sessionTracker.start = Date.now();
            this.score = 0;
            this.updateScore(0);
            this.elements['hint-text'].style.opacity = '1';
            setTimeout(() => { this.elements['hint-text'].style.opacity = '0'; }, 5000);
            
            if (this.game) this.game.start(this.activeRule);
        }, 3000);
    }
    
    showRuleSplash() {
        this.elements['splash-rule-name'].textContent = this.activeRule.name;
        this.elements['splash-rule-desc'].textContent = this.activeRule.description;
        this.elements['rule-splash'].classList.add('visible');
        setTimeout(() => this.elements['rule-splash'].classList.remove('visible'), 3000);
    }
    
    showRuleInfo() {
        this.showRuleSplash();
    }
    
    toggleTooltip() {
        const tooltip = this.elements['rule-tooltip'];
        tooltip.textContent = `${this.activeRule.description}\n\nModifiers: ${JSON.stringify(this.activeRule.modifiers, null, 2)}`;
        tooltip.classList.toggle('visible');
        setTimeout(() => tooltip.classList.remove('visible'), 5000);
    }
    
    updateScore(newScore) {
        this.score = newScore;
        const scoreEl = this.elements['score-value'];
        scoreEl.textContent = newScore;
        scoreEl.classList.add('pop');
        setTimeout(() => scoreEl.classList.remove('pop'), 150);
    }
    
    gameOver(finalScore) {
        this.elements['game-over'].classList.add('shake');
        setTimeout(() => this.elements['game-over'].classList.remove('shake'), 300);
        
        this.elements['final-score'].textContent = finalScore;
        const isNewBest = finalScore > this.bestScore;
        if (isNewBest) {
            this.bestScore = finalScore;
            localStorage.setItem('oneRule_bestScore', finalScore);
        }
        this.elements['best-score-display'].textContent = `BEST: ${this.bestScore}${isNewBest ? ' 🏆' : ''}`;
        
        this.setState(GameState.GAME_OVER);
        this.elements['game-over'].classList.add('visible');
    }
    
    async shareScore() {
        const text = `🎮 OneRule | Score: ${this.score} | Rule: ${this.activeRule.name} | #OneRuleChallenge`;
        if (navigator.share) {
            try { await navigator.share({ title: 'OneRule', text }); }
            catch (err) { console.log('Share cancelled'); }
        } else {
            try { await navigator.clipboard.writeText(text); this.showToast('Score copié ! 📋'); }
            catch { this.showToast('Partage non supporté'); }
        }
    }
    
    async showRewardedAd() {
        if (this.adCount >= this.maxAds) { this.showToast('Plus de pubs disponibles'); return; }
        
        const btn = document.getElementById('continue-ad-btn');
        btn.disabled = true;
        btn.textContent = 'CHARGEMENT...';
        
        await new Promise(r => setTimeout(r, 1500));
        
        this.adCount++;
        localStorage.setItem('oneRule_adCount', this.adCount);
        this.showToast('Vie supplémentaire !');
        this.elements['game-over'].classList.remove('visible');
        this.setState(GameState.PLAYING);
        
        btn.disabled = false;
        btn.textContent = 'CONTINUE (AD)';
    }
    
    restartGame() {
        this.elements['game-over'].classList.remove('visible');
        this.startGame();
    }
    
    returnToMenu() {
        this.setState(GameState.MENU);
        this.elements['game-over'].classList.remove('visible');
        this.elements['hud'].style.display = 'none';
        this.elements['main-menu'].classList.remove('hidden');
        if (this.game) this.game.stop();
    }
    
    showPanel(panel) {
        this.elements[`${panel}-panel`].classList.add('visible');
        if (panel === 'leaderboard') this.displayLeaderboard();
    }
    
    hidePanel(panel) {
        this.elements[`${panel}-panel`].classList.remove('visible');
    }
    
    displayLeaderboard() {
        const list = document.getElementById('leaderboard-list');
        const scores = JSON.parse(localStorage.getItem('oneRule_scores') || '[]');
        list.innerHTML = scores.slice(0, 10).map((s, i) => `
            <div style="display: flex; justify-content: space-between; padding: 15px; border-bottom: 1px solid rgba(255,255,255,0.1);">
                <span style="color: #00FFCC;">#${i+1}</span>
                <span style="color: white; font-weight: bold;">${s.score}</span>
                <span style="color: rgba(255,255,255,0.6); font-size: 12px;">${s.rule}</span>
            </div>
        `).join('') || '<div style="text-align:center;padding:40px;color:#666;">Aucun score</div>';
    }
    
    setState(state) {
        this.currentState = state;
        console.log("[UI] State:", state);
    }
    
    showToast(message) {
        const toast = this.elements['toast'];
        toast.textContent = message;
        toast.classList.add('visible');
        setTimeout(() => toast.classList.remove('visible'), 2000);
    }
    
    updateTheme(visualMode) {
        const container = document.getElementById('game-container');
        container.className = `theme-${visualMode}`;
    }
    
    setGame(game) { this.game = game; }
}

// ============= GAME ENGINE =============
class GameEngine {
    constructor(canvas, uiManager) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.ui = uiManager;
        this.running = false;
        this.obstacles = [];
        this.player = { lane: 1, y: 0, vy: 0 };
        this.gravity = 0.8;
        this.jumpForce = -14;
        this.baseSpeed = 7;
        this.score = 0;
        this.lastScoreUpdate = 0;
        
        this.resizeCanvas();
        window.addEventListener('resize', () => this.resizeCanvas());
        this.setupInput();
    }
    
    resizeCanvas() {
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
        this.laneWidth = this.canvas.width / 3;
        this.groundY = this.canvas.height - 120;
        this.player.y = this.groundY - 35;
    }
    
    setupInput() {
        let touchStart = { x: 0, y: 0 };
        
        this.canvas.addEventListener('touchstart', e => {
            e.preventDefault();
            const t = e.touches[0];
            touchStart = { x: t.clientX, y: t.clientY };
        });
        
        this.canvas.addEventListener('touchmove', e => e.preventDefault());
        
        this.canvas.addEventListener('touchend', e => {
            e.preventDefault();
            if (!this.running) return;
            
            const t = e.changedTouches[0];
            const dx = t.clientX - touchStart.x;
            const dy = t.clientY - touchStart.y;
            
            // Swipe horizontal
            if (Math.abs(dx) > 30) {
                let dir = dx > 0 ? 1 : -1;
                if (this.rule?.modifiers?.invertControls) dir *= -1;
                this.player.lane = Math.max(0, Math.min(2, this.player.lane + dir));
                if (GameConfig.haptics.enabled) navigator.vibrate?.(10);
            }
            
            // Jump
            if (dy < -30 && this.player.y >= this.groundY - 35) {
                this.player.vy = this.jumpForce * (this.rule?.modifiers?.jumpHeightMultiplier || 1);
                if (GameConfig.haptics.enabled) navigator.vibrate?.(20);
            }
        });
    }
    
    start(rule) {
        this.rule = rule;
        this.running = true;
        this.score = 0;
        this.obstacles = [];
        this.player = { lane: 1, y: this.groundY - 35, vy: 0 };
        this.lastObstacleSpawn = 0;
        requestAnimationFrame((t) => this.gameLoop(t));
    }
    
    stop() {
        this.running = false;
    }
    
    gameLoop(timestamp) {
        if (!this.running) return;
        
        // Physics
        const reverseGravity = this.rule?.modifiers?.reverseGravity;
        const gravity = reverseGravity ? -this.gravity : this.gravity;
        const groundY = reverseGravity ? 35 : this.groundY - 35;
        
        this.player.vy += gravity;
        this.player.y += this.player.vy;
        
        if ((reverseGravity && this.player.y <= groundY) || (!reverseGravity && this.player.y >= groundY)) {
            this.player.y = groundY;
            this.player.vy = 0;
        }
        
        // Obstacles
        const speed = this.baseSpeed * (this.rule?.modifiers?.speedMultiplier || 1);
        if (!this.lastObstacleSpawn || timestamp - this.lastObstacleSpawn > 900 / (this.rule?.modifiers?.obstacleDensity || 1)) {
            this.obstacles.push({
                lane: Math.floor(Math.random() * 3),
                y: reverseGravity ? this.canvas.height + 40 : -40,
                type: ['circle', 'square', 'triangle'][Math.floor(Math.random() * 3)]
            });
            this.lastObstacleSpawn = timestamp;
        }
        
        this.obstacles = this.obstacles.filter(obs => {
            obs.y += reverseGravity ? -speed : speed;
            
            // Collision
            const playerRect = {
                x: this.player.lane * this.laneWidth + (this.laneWidth - 35) / 2,
                y: this.player.y,
                w: 35, h: 35
            };
            const obsRect = {
                x: obs.lane * this.laneWidth + (this.laneWidth - 40) / 2,
                y: reverseGravity ? this.canvas.height - obs.y - 40 : obs.y,
                w: 40, h: 40
            };
            
            if (playerRect.x < obsRect.x + obsRect.w && playerRect.x + playerRect.w > obsRect.x &&
                playerRect.y < obsRect.y + obsRect.h && playerRect.y + playerRect.h > obsRect.y) {
                this.gameOver();
                return false;
            }
            
            return (reverseGravity ? obs.y + 40 > 0 : obs.y < this.canvas.height);
        });
        
        // Score
        if (!this.lastScoreUpdate || timestamp - this.lastScoreUpdate > 1000) {
            this.score++;
            this.ui.updateScore(this.score);
            this.lastScoreUpdate = timestamp;
        }
        
        this.render();
        requestAnimationFrame((t) => this.gameLoop(t));
    }
    
    render() {
        this.ctx.fillStyle = getComputedStyle(document.getElementById('game-container')).backgroundColor || '#0A0A1A';
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        
        // Lanes
        this.ctx.strokeStyle = '#00FFCC22';
        this.ctx.lineWidth = 2;
        for (let i = 1; i < 3; i++) {
            this.ctx.beginPath();
            this.ctx.moveTo(i * this.laneWidth, 0);
            this.ctx.lineTo(i * this.laneWidth, this.canvas.height);
            this.ctx.stroke();
        }
        
        // Obstacles
        this.obstacles.forEach(obs => {
            const x = obs.lane * this.laneWidth + (this.laneWidth - 40) / 2;
            const y = this.rule?.modifiers?.reverseGravity ? this.canvas.height - obs.y - 40 : obs.y;
            
            this.ctx.fillStyle = ['#FF3366', '#00FFCC', '#FFCC00'][obs.lane] || '#FF3366';
            this.ctx.shadowColor = '#00FFCC';
            this.ctx.shadowBlur = 15;
            
            if (obs.type === 'circle') {
                this.ctx.beginPath();
                this.ctx.arc(x + 20, y + 20, 20, 0, Math.PI * 2);
                this.ctx.fill();
            } else if (obs.type === 'square') {
                this.ctx.fillRect(x, y, 40, 40);
            } else {
                this.ctx.beginPath();
                this.ctx.moveTo(x + 20, y);
                this.ctx.lineTo(x + 40, y + 40);
                this.ctx.lineTo(x, y + 40);
                this.ctx.closePath();
                this.ctx.fill();
            }
            this.ctx.shadowBlur = 0;
        });
        
        // Player
        const px = this.player.lane * this.laneWidth + (this.laneWidth - 35) / 2;
        this.ctx.fillStyle = '#FFFFFF';
        this.ctx.shadowColor = '#00CCFF';
        this.ctx.shadowBlur = 20;
        this.ctx.beginPath();
        this.ctx.arc(px + 17.5, this.player.y + 17.5, 17.5, 0, Math.PI * 2);
        this.ctx.fill();
        this.ctx.shadowBlur = 0;
    }
    
    gameOver() {
        this.running = false;
        if (GameConfig.haptics.enabled) navigator.vibrate?.([50, 30, 50]);
        
        const scores = JSON.parse(localStorage.getItem('oneRule_scores') || '[]');
        scores.push({ score: this.score, rule: this.rule?.name || 'Standard', date: new Date().toISOString() });
        scores.sort((a, b) => b.score - a.score);
        localStorage.setItem('oneRule_scores', JSON.stringify(scores.slice(0, 20)));
        
        this.ui.gameOver(this.score);
    }
}

// ============= INITIALIZATION =============
document.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('game-canvas');
    const uiManager = new UIManager();
    const gameEngine = new GameEngine(canvas, uiManager);
    uiManager.setGame(gameEngine);
    
    // Reset daily ad count
    const today = new Date().toDateString();
    if (localStorage.getItem('oneRule_adDate') !== today) {
        localStorage.setItem('oneRule_adDate', today);
        localStorage.setItem('oneRule_adCount', '0');
    }
    
    console.log("[OneRule] Game ready! v" + GameConfig.version);
});