/* Willow and comet animation adapted from wangxj26/starlit-christmas-tree (Apache-2.0). */
export function createFireworks(fwCanvas) {
    let launchedAt = -Infinity;
        const fwCtx = fwCanvas.getContext('2d');
        let fwWidth, fwHeight, fwScale;
        let particles = [];
        let smokes = [];
        const launches = new Set();
        function queueLaunch(callback, delay) {
            const timer = setTimeout(() => {
                launches.delete(timer);
                callback();
            },delay);
            launches.add(timer);
        }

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
                queueLaunch(() => { particles.push(new Shell(cx, fwHeight, targetX, targetY, 'willow', depth)); }, i * 200);
            }
            queueLaunch(() => {
                for (let i = 0; i < 6; i++) {
                    const x = (i < 3) ? (fwWidth * 0.15 + i*30*fwScale) : (fwWidth * 0.85 - (i-3)*30*fwScale);
                    const tx = x + (i < 3 ? 50 : -50) * fwScale;
                    queueLaunch(() => { particles.push(new Shell(x, fwHeight, tx, fwHeight*0.6, 'comet', 0.8)); }, i * 150);
                }
            }, 1200);
            queueLaunch(() => {
                for (let i = 0; i < 3; i++) {
                    const x = cx + (i - 1) * 200 * fwScale;
                    queueLaunch(() => { particles.push(new Shell(x, fwHeight, x, fwHeight*0.3, 'willow', 1.0)); }, i * 300);
                }
            }, 2000);
        }

        // ==========================================
    let dirty = false;
    let elapsed = 0;
    let fineElapsed = 0;
    let dedicationDust = [];
    const fingertipDust = [];
    const goldGlow = document.createElement('canvas');
    goldGlow.width = goldGlow.height = 32;
    const goldInk = goldGlow.getContext('2d');
    const goldGradient = goldInk.createRadialGradient(16,16,0,16,16,16);
    goldGradient.addColorStop(0,'#fff5db');
    goldGradient.addColorStop(.35,'#ffd493a0');
    goldGradient.addColorStop(1,'#f6a44f00');
    goldInk.fillStyle=goldGradient;
    goldInk.fillRect(0,0,32,32);
    const tipTrace = [];
    let lastTip;
    let ring;
    let introComets = [];

    function releaseWords(lines, destination) {
        dedicationDust = [];
        const range = document.createRange();
        for (const line of lines) {
            const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
            while (walker.nextNode()) {
                const node = walker.currentNode;
                for (let i = 0; i < node.length; i++) {
                    if (!node.data[i].trim()) continue;
                    range.setStart(node, i);
                    range.setEnd(node, i + 1);
                    const bounds = range.getBoundingClientRect();
                    for (let count = 0; count < 8; count++) {
                        dedicationDust.push({
                            x: bounds.left + random(0.12, 0.88) * bounds.width,
                            y: bounds.top + random(0.24, 0.81) * bounds.height,
                            targetX: destination.x + random(-0.09, 0.09) * fwWidth,
                            targetY: destination.y + random(-8, 8),
                            sway: random(-38, 38) * fwScale, age: -random(0, .37),
                            life: random(.63, 1.52), size: random(1.1, 4.2)
                        });
                    }
                }
            }
        }
    }

    function fingertip(point) {
        if (!point) {
            lastTip = undefined;
            return;
        }
        const x = point.x * fwWidth, y = point.y * fwHeight;
        const distance = lastTip ? Math.hypot(x-lastTip.x,y-lastTip.y) : 0;
        const count = Math.min(15, Math.ceil(distance / 5) + 2);
        const previous = distance < fwWidth*.35 ? (lastTip ?? {x,y}) : {x,y};
        for (let i = 0; i < count; i++) {
            const step = (i + 1) / count;
            fingertipDust.push({
                x: previous.x + (x-previous.x)*step + random(-3,3),
                y: previous.y + (y-previous.y)*step + random(-3,3),
                vx: random(-16,16), vy: random(-13,11),
                age: 0, life: random(.16,.46), size: random(2.3,5.8)
            });
        }
        if (distance >= fwWidth*.35) tipTrace.length = 0;
        if (distance > 1.3 || !lastTip) tipTrace.push({x,y,age:0});
        lastTip = {x,y};
    }

    function introBurst(star, reduced) {
        ring = { ...star, age: 0, life: reduced ? .55 : 1.05, reduced };
        if (reduced) return;
        for (const direction of fwWidth < 580 ? [1] : [-1,1]) {
            const width = Math.min(fwWidth*.29,230);
            const x = star.x + direction * width;
            const y = star.y + fwHeight*(direction > 0 ? .135 : .055);
            for (let i = 0; i < 17; i++) {
                const angle = random(-Math.PI, Math.PI), speed = random(35, 96) * fwScale;
                introComets.push({
                    x, y, vx: Math.cos(angle)*speed, vy: Math.sin(angle)*speed,
                    age: direction > 0 ? -.16 : -.02, life: random(.6,1.13)
                });
            }
        }
    }

    function mote(x, y, diameter, opacity) {
        fwCtx.globalAlpha = opacity;
        fwCtx.drawImage(goldGlow, x-diameter/2, y-diameter/2, diameter, diameter);
    }

    function paintFineEffects(dt) {
        for (let i = dedicationDust.length-1; i >= 0; i--) {
            const p = dedicationDust[i];
            p.age += dt;
            if (p.age >= p.life) {
                dedicationDust.splice(i,1);
                continue;
            }
            if (p.age < 0) continue;
            const progress = p.age / p.life;
            const x = p.x + (p.targetX-p.x)*progress*progress + Math.sin(progress*Math.PI)*p.sway;
            const y = p.y + (p.targetY-p.y)*progress*progress;
            mote(x,y,p.size,Math.min(1,progress*12)*Math.pow(1-progress,.73)*.83);
        }
        for (let i = fingertipDust.length-1; i >= 0; i--) {
            const p = fingertipDust[i];
            p.age += dt;
            if (p.age >= p.life) {
                fingertipDust.splice(i,1);
                continue;
            }
            mote(p.x+p.vx*p.age,p.y+p.vy*p.age,p.size,(1-p.age/p.life)*.67);
        }
        for (const point of tipTrace) point.age += dt;
        while (tipTrace[0]?.age > .30) tipTrace.shift();
        fwCtx.globalAlpha = 1;
        fwCtx.lineCap = 'round';
        for (let i=1; i<tipTrace.length; i++) {
            const a=tipTrace[i-1], b=tipTrace[i];
            const opacity=(1-a.age/.30)*.47;
            fwCtx.lineWidth=1.3;
            fwCtx.strokeStyle='rgba(255,210,139,'+opacity+')';
            fwCtx.beginPath();
            fwCtx.moveTo(a.x,a.y);
            fwCtx.lineTo(b.x,b.y);
            fwCtx.stroke();
        }
        if (lastTip) {
            mote(lastTip.x,lastTip.y,15,.59);
            mote(lastTip.x,lastTip.y,5,.92);
        }
        fwCtx.globalAlpha = 1;
        if (ring) {
            ring.age += dt;
            const progress = ring.age/ring.life;
            if (progress >= 1) ring = undefined;
            else {
                const radius = ring.reduced ? 20 : 9 + Math.min(180,fwWidth*.24) * Math.sqrt(progress);
                fwCtx.strokeStyle = 'rgba(255,212,143,' + (.46*Math.sin(Math.PI*progress)*Math.pow(1-progress,.68)) + ')';
                fwCtx.lineWidth = 1.2;
                fwCtx.beginPath();
                fwCtx.ellipse(ring.x,ring.y,radius,radius*.81,0,0,Math.PI*2);
                fwCtx.stroke();
            }
        }
        for (let i = introComets.length-1; i >= 0; i--) {
            const p = introComets[i];
            p.age += dt;
            if (p.age >= p.life) {
                introComets.splice(i,1);
                continue;
            }
            if (p.age < 0) continue;
            const tail = Math.max(0,p.age-.17);
            const intensity = Math.min(1,p.age*10)*Math.pow(1-p.age/p.life,.82);
            const x = p.x+p.vx*p.age, y = p.y+p.vy*p.age+43*p.age*p.age;
            fwCtx.globalAlpha = 1;
            fwCtx.strokeStyle = 'rgba(255,198,121,' + intensity*.8 + ')';
            fwCtx.lineWidth = .85;
            fwCtx.beginPath();
            fwCtx.moveTo(p.x+p.vx*tail,p.y+p.vy*tail+43*tail*tail);
            fwCtx.quadraticCurveTo(p.x+p.vx*(p.age+tail)/2, p.y+p.vy*(p.age+tail)/2+43*p.age*tail, x,y);
            fwCtx.stroke();
            mote(x,y,4.7,intensity*.85);
        }
        fwCtx.globalAlpha = 1;
    }
    function paint(dt, realDt) {
        elapsed += dt;
        fineElapsed += realDt;
        const fineEffects = dedicationDust.length || fingertipDust.length || lastTip || ring || introComets.length;
        if (!dirty && !particles.length && !smokes.length && !fineEffects) {
            elapsed = fineElapsed = 0;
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
        paintFineEffects(fineElapsed);
        fineElapsed=0;
        dirty = !!(particles.length || smokes.length || fineEffects);
    }
    resizeFireworks();
    return {
        resize: resizeFireworks, paint, fingertip, releaseWords, introBurst,
        clearIntro() { dedicationDust = []; ring = undefined; introComets = []; },
        clearForReplay() {
            launches.forEach(timer => clearTimeout(timer));
            launches.clear();
            particles = [];
            smokes = [];
            fingertipDust.length = tipTrace.length = 0;
            lastTip = undefined;
            launchedAt = -Infinity;
            fwCtx.clearRect(0,0,fwWidth,fwHeight);
        },
        get fineEffects() { return { textDust: dedicationDust.length, tail: fingertipDust.length, ring: Boolean(ring), comets: introComets.length }; },
        trigger() {
            if (performance.now() - launchedAt < 4600) return false;
            launchedAt = performance.now();
            launch();
            return true;
        },
        get active() { return particles.length; }
    };
}