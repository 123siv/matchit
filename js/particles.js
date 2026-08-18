/* -------------------------------------------------------------
   CANDY RUSH DELUXE - OPTIMIZED CANVAS PARTICLE ENGINE
   High-energy plasma laser beams, electric slice trails, shockwaves
   ------------------------------------------------------------- */

class ParticleEngine {
  constructor(canvasId) {
    this.canvas = document.getElementById(canvasId);
    this.ctx = this.canvas.getContext('2d');
    this.particles = [];
    this.floatingTexts = [];
    this.lasers = [];
    this.confetti = [];
    this.isRunning = false;
    
    this.resizeCanvas();
    window.addEventListener('resize', () => this.resizeCanvas());

    this.animate = this.animate.bind(this);
  }

  resizeCanvas() {
    const rect = this.canvas.getBoundingClientRect();
    this.canvas.width = rect.width * (window.devicePixelRatio || 1);
    this.canvas.height = rect.height * (window.devicePixelRatio || 1);
    this.ctx.scale(window.devicePixelRatio || 1, window.devicePixelRatio || 1);
    this.width = rect.width;
    this.height = rect.height;
  }

  wake() {
    if (!this.isRunning) {
      this.isRunning = true;
      requestAnimationFrame(this.animate);
    }
  }

  createPopBurst(x, y, color) {
    const particleCount = 10;
    for (let i = 0; i < particleCount; i++) {
      const angle = (Math.PI * 2 / particleCount) * i + Math.random() * 0.4;
      const speed = 2.5 + Math.random() * 4;
      this.particles.push({
        x: x,
        y: y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 3.5 + Math.random() * 4,
        color: color || '#ffffff',
        alpha: 1,
        decay: 0.03 + Math.random() * 0.02,
        gravity: 0.12
      });
    }
    this.wake();
  }

  createBombExplosion(x, y) {
    this.particles.push({
      x: x,
      y: y,
      radius: 4,
      maxRadius: 70,
      color: '#ff4081',
      alpha: 1,
      type: 'shockwave'
    });

    for (let i = 0; i < 20; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 3 + Math.random() * 6;
      this.particles.push({
        x: x,
        y: y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 4 + Math.random() * 5,
        color: ['#ffeb3b', '#ff4081', '#00e676', '#ffffff'][Math.floor(Math.random() * 4)],
        alpha: 1,
        decay: 0.03,
        gravity: 0.15
      });
    }
    this.wake();
  }

  // DYNAMIC PLASMA LASER BEAM FOR ROW/COLUMN CUTTING
  createLaserBeam(row, col, isHorizontal, cellSize) {
    const startX = (col + 0.5) * cellSize;
    const startY = (row + 0.5) * cellSize;

    // Glowing main laser beam line
    this.lasers.push({
      x: startX,
      y: startY,
      isHorizontal: isHorizontal,
      cellSize: cellSize,
      alpha: 1,
      width: 24,
      coreWidth: 8,
      pulse: 0
    });

    // Spawn electric plasma arc particles along the laser beam path
    const count = 35;
    for (let i = 0; i < count; i++) {
      let px, py, vx, vy;
      if (isHorizontal) {
        px = (i / count) * this.width;
        py = startY;
        vx = (Math.random() - 0.5) * 2;
        vy = (Math.random() - 0.5) * 7;
      } else {
        px = startX;
        py = (i / count) * this.height;
        vx = (Math.random() - 0.5) * 7;
        vy = (Math.random() - 0.5) * 2;
      }

      this.particles.push({
        x: px,
        y: py,
        vx: vx,
        vy: vy,
        size: 2.5 + Math.random() * 4,
        color: ['#00e676', '#00e5ff', '#ffeb3b', '#ffffff'][Math.floor(Math.random() * 4)],
        alpha: 1,
        decay: 0.04 + Math.random() * 0.03,
        gravity: 0
      });
    }

    this.wake();
  }

  addFloatingText(text, x, y, options = {}) {
    this.floatingTexts.push({
      text: text,
      x: x,
      y: y,
      vy: -1.8,
      alpha: 1,
      scale: options.scale || 1,
      color: options.color || '#ffeb3b',
      fontSize: options.fontSize || 20,
      decay: options.decay || 0.025
    });
    this.wake();
  }

  addComboBanner(comboText) {
    this.addFloatingText(comboText, this.width / 2, this.height / 2, {
      color: '#ffffff',
      fontSize: 32,
      scale: 1.4,
      decay: 0.018
    });
  }

  createConfetti() {
    for (let i = 0; i < 50; i++) {
      this.confetti.push({
        x: Math.random() * this.width,
        y: -10 - Math.random() * 80,
        vx: (Math.random() - 0.5) * 3,
        vy: 2.5 + Math.random() * 4,
        size: 7 + Math.random() * 6,
        color: ['#ff3366', '#2d8bff', '#10d07a', '#ffc800', '#a855f7'][Math.floor(Math.random() * 5)],
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.15,
        alpha: 1
      });
    }
    this.wake();
  }

  animate() {
    this.ctx.clearRect(0, 0, this.width, this.height);

    let activeItems = 0;

    // Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];

      if (p.type === 'shockwave') {
        p.radius += 4;
        p.alpha -= 0.05;
        this.ctx.save();
        this.ctx.beginPath();
        this.ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        this.ctx.strokeStyle = p.color;
        this.ctx.lineWidth = 3;
        this.ctx.globalAlpha = Math.max(0, p.alpha);
        this.ctx.stroke();
        this.ctx.restore();

        if (p.alpha <= 0 || p.radius >= p.maxRadius) {
          this.particles.splice(i, 1);
        } else {
          activeItems++;
        }
        continue;
      }

      p.x += p.vx;
      p.y += p.vy;
      p.vy += p.gravity || 0;
      p.alpha -= p.decay;

      this.ctx.save();
      this.ctx.globalAlpha = Math.max(0, p.alpha);
      this.ctx.fillStyle = p.color;
      this.ctx.beginPath();
      this.ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      this.ctx.fill();
      this.ctx.restore();

      if (p.alpha <= 0) {
        this.particles.splice(i, 1);
      } else {
        activeItems++;
      }
    }

    // High-Energy Plasma Lasers
    for (let i = this.lasers.length - 1; i >= 0; i--) {
      const l = this.lasers[i];
      l.alpha -= 0.05;
      l.pulse += 0.4;

      const outerGlowWidth = l.width + Math.sin(l.pulse) * 8;

      // Outer Plasma Glow
      this.ctx.save();
      this.ctx.globalAlpha = Math.max(0, l.alpha * 0.7);
      this.ctx.strokeStyle = '#00e5ff';
      this.ctx.lineWidth = outerGlowWidth;
      this.ctx.beginPath();
      if (l.isHorizontal) {
        this.ctx.moveTo(0, l.y);
        this.ctx.lineTo(this.width, l.y);
      } else {
        this.ctx.moveTo(l.x, 0);
        this.ctx.lineTo(l.x, this.height);
      }
      this.ctx.stroke();
      this.ctx.restore();

      // White Hot Core
      this.ctx.save();
      this.ctx.globalAlpha = Math.max(0, l.alpha);
      this.ctx.strokeStyle = '#ffffff';
      this.ctx.lineWidth = l.coreWidth;
      this.ctx.beginPath();
      if (l.isHorizontal) {
        this.ctx.moveTo(0, l.y);
        this.ctx.lineTo(this.width, l.y);
      } else {
        this.ctx.moveTo(l.x, 0);
        this.ctx.lineTo(l.x, this.height);
      }
      this.ctx.stroke();
      this.ctx.restore();

      if (l.alpha <= 0) {
        this.lasers.splice(i, 1);
      } else {
        activeItems++;
      }
    }

    // Floating Texts
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y += ft.vy;
      ft.alpha -= ft.decay;

      this.ctx.save();
      this.ctx.globalAlpha = Math.max(0, ft.alpha);
      this.ctx.font = `900 ${ft.fontSize * ft.scale}px Outfit, sans-serif`;
      this.ctx.textAlign = 'center';
      this.ctx.fillStyle = ft.color;
      this.ctx.fillText(ft.text, ft.x, ft.y);
      this.ctx.restore();

      if (ft.alpha <= 0) {
        this.floatingTexts.splice(i, 1);
      } else {
        activeItems++;
      }
    }

    // Confetti
    for (let i = this.confetti.length - 1; i >= 0; i--) {
      const c = this.confetti[i];
      c.x += c.vx;
      c.y += c.vy;
      c.rotation += c.vRot;

      if (c.y > this.height) {
        c.alpha -= 0.08;
      }

      this.ctx.save();
      this.ctx.globalAlpha = Math.max(0, c.alpha);
      this.ctx.translate(c.x, c.y);
      this.ctx.rotate(c.rotation);
      this.ctx.fillStyle = c.color;
      this.ctx.fillRect(-c.size / 2, -c.size / 2, c.size, c.size / 2);
      this.ctx.restore();

      if (c.alpha <= 0) {
        this.confetti.splice(i, 1);
      } else {
        activeItems++;
      }
    }

    if (activeItems > 0) {
      requestAnimationFrame(this.animate);
    } else {
      this.isRunning = false;
    }
  }
}
