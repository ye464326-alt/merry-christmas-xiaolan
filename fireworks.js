/* Willow and comet animation adapted from wangxj26/starlit-christmas-tree (Apache-2.0). */
export function createFireworks(fwCanvas) {
    let launchedAt = -Infinity;
        const fwCtx = fwCanvas.getContext('2d');
        let fwWidth, fwHeight, fwScale;
        let particles = [];
        let smokes = [];

        const glowCanvas = document.createElement('canvas'); glowCanvas.width = 32; glowCanvas.height = 32;
        const gCtx = glowCanvas.getContext('2d'); const gradG = gCtx.createRadialGradient(16, 16, 0, 16, 16, 16);
        gradG.addColorStop(0, 'rgba(255, 255, 255, 1)'); gradG.addColorStop(0.4, 'rgba(255, 255, 255, 0.2)'); gradG.addColorStop(1, 'rgba(255, 255, 255, 0)');
        gCtx.fillStyle = gradG; gCtx.fillRect(0, 0, 32, 32);
        const smokeCanvas = document.createElement('canvas'); smokeCanvas.width = 128; smokeCanvas.height = 128;
        const smCtx = smokeCanvas.getContext('2d'); const smGrad = smCtx.createRadialGradient(64, 64, 0, 64, 64, 64);
        smGrad.addColorStop(0, 'rgba(213, 166, 111, 0.7)'); smGrad.addColorStop(0.3, 'rgba(164, 101, 52, 0.26)'); smGrad.addColorStop(1, 'rgba(82, 46, 31, 0)');
        smCtx.fillStyle = smGrad; smCtx.fillRect(0, 0, 128, 128);

        const random = (min, max) => Math.random() * (max - min) + min;
        const SPEED_MOD = 0.7;

        // 梦幻调色：金、香槟、霞粉、丁香紫、银白
        const FW_COLORS = [
            { name: 'gold', r: 255, g: 214, b: 150 },
            { name: 'champagne', r: 255, g: 240, b: 205 },
            { name: 'honey', r: 247, g: 183, b: 113 },
            { name: 'amber', r: 230, g: 147, b: 72 }
        ];

        class Smoke { constructor(x, y) { this.x = x; this.y = y; this.vx = random(-0.25, 0.25) * fwScale * SPEED_MOD; this.vy = random(-0.15, 0.15) * fwScale * SPEED_MOD; this.size = random(20, 45) * fwScale; this.growth = random(0.15, 0.3) * fwScale * SPEED_MOD; this.life = random(60, 100) / SPEED_MOD; this.maxLife = this.life; this.alphaStart = random(0.15, 0.3); } update() { this.x += this.vx; this.y += this.vy; this.size += this.growth; this.life--; return this.life > 0; } draw() { const progress = this.life / this.maxLife; const currentAlpha = this.alphaStart * Math.pow(progress, 2.0); if (currentAlpha > 0.005) { fwCtx.save(); fwCtx.globalCompositeOperation = 'source-over'; fwCtx.globalAlpha = currentAlpha; const drawSize = this.size * 2; fwCtx.drawImage(smokeCanvas, this.x - drawSize/2, this.y - drawSize/2, drawSize, drawSize); fwCtx.restore(); } } }

        class Spark { constructor(x, y, vx, vy, isGlitter = false) { this.x = x; this.y = y; this.isGlitter = isGlitter; if (isGlitter) { this.vx = (vx * 0.1 + random(-0.5, 0.5) * fwScale) * SPEED_MOD; this.vy = (vy * 0.1 + random(-0.5, 0.5) * fwScale) * SPEED_MOD; this.friction = 0.92; this.gravity = 0.015 * fwScale * SPEED_MOD; this.life = random(60, 100) / SPEED_MOD; this.maxLife = this.life; this.size = random(1, 2.5) * fwScale; this.flickerSpeed = random(0.3, 0.6) * SPEED_MOD; } else { this.vx = (vx * 0.3 + random(-1.5, 1.5) * fwScale) * SPEED_MOD; this.vy = (vy * 0.3 + random(-1.5, 1.5) * fwScale) * SPEED_MOD; this.friction = 0.96; this.gravity = 0.06 * fwScale * SPEED_MOD; this.life = random(40, 80) / SPEED_MOD; this.maxLife = this.life; this.size = random(1, 3) * fwScale; this.flickerSpeed = random(0.1, 0.3) * SPEED_MOD; } this.flickerOffset = random(0, 100); } update() { this.vx *= this.friction; this.vy *= this.friction; this.vy += this.gravity; this.x += this.vx; this.y += this.vy; this.life -= 1; return this.life > 0; } draw() { const flicker = Math.abs(Math.sin(this.life * this.flickerSpeed + this.flickerOffset)); const baseAlpha = this.life / this.maxLife; const finalAlpha = baseAlpha * (0.3 + flicker * 0.7); fwCtx.fillStyle = `rgba(255, 246, 224, ${finalAlpha})`; fwCtx.beginPath(); fwCtx.arc(this.x, this.y, this.size, 0, Math.PI * 2); fwCtx.fill(); } }

        class WillowParticle {
            constructor(x, y, angle, speed, color, depthScale) {
                this.x = x; this.y = y;
                this.vx = Math.cos(angle) * speed * SPEED_MOD;
                this.vy = Math.sin(angle) * speed * SPEED_MOD;
                this.friction = 0.94;
                this.gravity = 0.07 * fwScale * SPEED_MOD;
                this.life = random(180, 250) / SPEED_MOD; this.maxLife = this.life;
                this.trail = []; this.maxTrail = 20;
                this.color = color; this.depthScale = depthScale;
                this.width = (color.name === 'champagne' ? 3.0 : 2.0) * fwScale * depthScale;
            }
            update() {
                this.trail.push({ x: this.x, y: this.y });
                if (this.trail.length > this.maxTrail) this.trail.shift();
                this.vx *= this.friction; this.vy *= this.friction; this.vy += this.gravity;
                this.x += this.vx; this.y += this.vy; this.life--;
                if (this.life % 8 === 0) smokes.push(new Smoke(this.x, this.y));
                return this.life > 0;
            }
            draw() {
                if (this.trail.length < 2) return;
                const progress = this.life / this.maxLife;
                const alpha = Math.min(1, progress * 3) * 0.9;
                fwCtx.beginPath();
                fwCtx.moveTo(this.trail[0].x, this.trail[0].y);
                for (let i = 1; i < this.trail.length; i++) fwCtx.lineTo(this.trail[i].x, this.trail[i].y);
                fwCtx.lineTo(this.x, this.y);
                fwCtx.lineCap = 'round';
                fwCtx.lineWidth = this.width * alpha;
                fwCtx.strokeStyle = `rgba(${this.color.r}, ${this.color.g}, ${this.color.b}, ${alpha})`;
                fwCtx.stroke();
                if (progress > 0.05) {
                    const s = this.width * 2.6;
                    fwCtx.drawImage(glowCanvas, this.x - s/2, this.y - s/2, s, s);
                }
            }
        }

        class Shell {
            constructor(x, y, targetX, targetY, type, depthScale) {
                this.x = x; this.y = y; this.targetY = targetY; this.type = type; this.depthScale = depthScale;
                const g = 0.15 * fwScale * SPEED_MOD;
                const dy = y - targetY;
                const vy = Math.sqrt(2 * g * dy);
                const t = vy / g;
                const dx = targetX - x;
                this.vx = dx / t; this.vy = -vy; this.gravity = g; this.isDead = false;
            }
            update() {
                this.vy += this.gravity; this.x += this.vx; this.y += this.vy;
                if (Math.random() > 0.7) smokes.push(new Smoke(this.x, this.y));
                if (this.vy >= 0) {
                    this.isDead = true;
                    if (this.type === 'willow') explodeWillow(this.x, this.y, this.depthScale);
                    else if (this.type === 'comet') explodeComet(this.x, this.y);
                    for (let i = 0; i < 6; i++) smokes.push(new Smoke(this.x + random(-10,10), this.y + random(-10,10)));
                }
                return !this.isDead;
            }
            draw() {
                const size = 6 * fwScale * this.depthScale;
                fwCtx.drawImage(glowCanvas, this.x - size, this.y - size, size*2, size*2);
                fwCtx.beginPath(); fwCtx.moveTo(this.x, this.y); fwCtx.lineTo(this.x - this.vx*2.5, this.y - this.vy*2.5);
                fwCtx.lineCap = 'round'; fwCtx.strokeStyle = 'rgba(255, 214, 160, 0.28)'; fwCtx.lineWidth = 8 * fwScale; fwCtx.stroke();
                fwCtx.beginPath(); fwCtx.moveTo(this.x, this.y); fwCtx.lineTo(this.x - this.vx*2.5, this.y - this.vy*2.5);
                fwCtx.strokeStyle = 'rgba(255, 252, 235, 0.95)'; fwCtx.lineWidth = 3 * fwScale; fwCtx.stroke();
            }
        }

        function explodeWillow(x, y, depthScale) {
            const count = 84;
            for (let i = 0; i < count; i++) {
                const angle = random(0, Math.PI * 2);
                const speed = random(5, 22) * fwScale * depthScale;
                const color = FW_COLORS[Math.floor(Math.random() * FW_COLORS.length)];
                particles.push(new WillowParticle(x, y, angle, speed, color, depthScale));
            }
        }
        function explodeComet(x, y) { for (let k = 0; k < 15; k++) { const ang = random(0, Math.PI * 2); const spd = random(2, 8) * fwScale; particles.push(new Spark(x, y, Math.cos(ang)*spd, Math.sin(ang)*spd, true)); } }
        function resizeFireworks() { fwWidth = fwCanvas.width = window.innerWidth; fwHeight = fwCanvas.height = window.innerHeight; fwScale = Math.max(0.58, Math.min(fwWidth, fwHeight) / 900); }

        function launch() {
            const cx = fwWidth / 2; const targetBaseY = fwHeight * 0.22; const spreadW = fwWidth * 0.62;
            const startX = cx - spreadW / 2; const stepX = spreadW / 4;
            for (let i = 0; i < 5; i++) {
                const targetX = startX + stepX * i;
                const targetY = targetBaseY + random(-50, 50) * fwScale;
                const depth = random(0.8, 1.2);
                setTimeout(() => { particles.push(new Shell(cx, fwHeight, targetX, targetY, 'willow', depth)); }, i * 200);
            }
            setTimeout(() => {
                for (let i = 0; i < 6; i++) {
                    const x = (i < 3) ? (fwWidth * 0.15 + i*30*fwScale) : (fwWidth * 0.85 - (i-3)*30*fwScale);
                    const tx = x + (i < 3 ? 50 : -50) * fwScale;
                    setTimeout(() => { particles.push(new Shell(x, fwHeight, tx, fwHeight*0.6, 'comet', 0.8)); }, i * 150);
                }
            }, 1200);
            setTimeout(() => {
                for (let i = 0; i < 3; i++) {
                    const x = cx + (i - 1) * 200 * fwScale;
                    setTimeout(() => { particles.push(new Shell(x, fwHeight, x, fwHeight*0.3, 'willow', 1.0)); }, i * 300);
                }
            }, 2000);
        }

        // ==========================================
    let dirty = false;
    let elapsed = 0;
    function paint(dt) {
        elapsed += dt;
        if (!dirty && !particles.length && !smokes.length) {
            elapsed = 0;
            return;
        }
        const step = 1 / 60;
        if (elapsed < step) return;
        fwCtx.clearRect(0, 0, fwWidth, fwHeight);
        fwCtx.globalCompositeOperation = 'lighter';
        // Keep the original 60 Hz trajectories on high-refresh and slower displays.
        while (elapsed >= step) {
            elapsed -= step;
            smokes = smokes.filter(s => s.update());
            for (let i = particles.length - 1; i >= 0; i--) {
                if (!particles[i].update()) particles.splice(i, 1);
            }
        }
        smokes.forEach(s => s.draw());
        particles.forEach(p => p.draw());
        dirty = !!(particles.length || smokes.length);
    }
    resizeFireworks();
    return {
        resize: resizeFireworks, paint,
        trigger() {
            if (performance.now() - launchedAt < 4600) return false;
            launchedAt = performance.now();
            launch();
            return true;
        },
        get active() { return particles.length; }
    };
}