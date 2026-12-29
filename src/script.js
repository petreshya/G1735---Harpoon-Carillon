(function () {
  "use strict";

  const VIEW_WIDTH = 1280;
  const VIEW_HEIGHT = 720;

  class StateManager {
    constructor(initialState = "title") {
      this.state = initialState;
      this.listeners = new Set();
    }

    setState(nextState) {
      if (nextState === this.state) {
        return;
      }

      const previousState = this.state;
      this.state = nextState;
      this.listeners.forEach((listener) => listener(nextState, previousState));
    }

    subscribe(listener) {
      this.listeners.add(listener);
      listener(this.state, null);
      return () => this.listeners.delete(listener);
    }

    is(...states) {
      return states.includes(this.state);
    }
  }

  class HarpoonCarillonGame {
    constructor(canvas) {
      this.canvas = canvas;
      this.context = canvas.getContext("2d");
      this.states = new StateManager("title");
      this.lastTimestamp = 0;
      this.elapsed = 0;
      this.frameRequest = null;
      this.width = VIEW_WIDTH;
      this.height = VIEW_HEIGHT;
      this.score = 0;
      this.depth = 0;
      this.energy = 100;
      this.visualTime = 0;
      this.harpoonPulse = 0;
      this.reelPulse = 0;

      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(canvas);

      canvas.addEventListener("game:harpoon", () => {
        if (this.states.is("playing")) {
          this.harpoonPulse = 1;
          this.energy = Math.max(0, this.energy - 4);
        }
      });

      canvas.addEventListener("game:reel", () => {
        if (this.states.is("playing")) {
          this.reelPulse = 1;
          this.score += 25;
        }
      });

      this.states.subscribe((state, previousState) => {
        if (state === "paused") {
          this.lastTimestamp = 0;
        }
        window.dispatchEvent(new CustomEvent("game:statechange", {
          detail: { state, previousState }
        }));
      });

      document.addEventListener("visibilitychange", () => {
        if (document.hidden && this.states.is("playing")) {
          this.setState("paused");
        }
      });

      this.resize();
      this.frameRequest = requestAnimationFrame((timestamp) => this.loop(timestamp));
    }

    setState(state) {
      this.states.setState(state);
    }

    getState() {
      return this.states.state;
    }

    resize() {
      const bounds = this.canvas.getBoundingClientRect();
      if (bounds.width === 0 || bounds.height === 0) {
        return;
      }

      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.round(bounds.width * pixelRatio);
      this.canvas.height = Math.round(bounds.height * pixelRatio);

      this.width = VIEW_WIDTH;
      this.height = VIEW_HEIGHT;
      this.scaleX = this.canvas.width / VIEW_WIDTH;
      this.scaleY = this.canvas.height / VIEW_HEIGHT;
    }

    update(deltaTime) {
      this.visualTime += deltaTime;

      if (!this.states.is("playing")) {
        return;
      }

      this.elapsed += deltaTime;
      this.depth = (this.elapsed * 2.4) % 999;
      this.energy = Math.min(100, this.energy + deltaTime * 1.25);
      this.harpoonPulse = Math.max(0, this.harpoonPulse - deltaTime * 2.4);
      this.reelPulse = Math.max(0, this.reelPulse - deltaTime * 2.4);

      const depthElement = document.querySelector("#depth-value");
      const scoreElement = document.querySelector("#score-value");
      const energyElement = document.querySelector("#energy-fill");
      const energyMeter = document.querySelector(".energy-meter");

      if (depthElement) {
        depthElement.textContent = `${Math.floor(this.depth)} m`;
      }
      if (scoreElement) {
        scoreElement.textContent = String(this.score).padStart(6, "0");
      }
      if (energyElement) {
        energyElement.style.width = `${this.energy}%`;
      }
      if (energyMeter) {
        energyMeter.setAttribute("aria-valuenow", String(Math.round(this.energy)));
      }
    }

    draw() {
      const context = this.context;
      context.setTransform(this.scaleX || 1, 0, 0, this.scaleY || 1, 0, 0);
      context.clearRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);

      this.drawSky(context);
      this.drawCloud(context, 115, 92, 0.92, 8);
      this.drawCloud(context, 430, 150, 0.72, 17);
      this.drawCloud(context, 800, 82, 1.12, 25);
      this.drawCloud(context, 1120, 178, 0.82, 12);
      this.drawDockPlatforms(context);

      const gradient = context.createLinearGradient(0, 0, 0, VIEW_HEIGHT);
      gradient.addColorStop(0, "rgba(169, 216, 239, 0)");
      gradient.addColorStop(0.62, "rgba(114, 178, 207, 0.12)");
      gradient.addColorStop(1, "rgba(87, 152, 181, 0.34)");
      context.fillStyle = gradient;
      context.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);

      context.save();
      context.globalAlpha = 0.7;
      context.fillStyle = "#ffffff";
      for (let index = 0; index < 18; index += 1) {
        const x = ((index * 83 + this.elapsed * 9) % (VIEW_WIDTH + 80)) - 40;
        const y = 80 + (index * 47) % 520;
        context.beginPath();
        context.arc(x, y, 3 + (index % 3), 0, Math.PI * 2);
        context.fill();
      }
      context.restore();

      this.drawCartoonHook(context);

      if (this.states.is("paused")) {
        context.fillStyle = "rgba(223, 243, 255, 0.18)";
        context.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
      }
    }

    drawSky(context) {
      const sky = context.createLinearGradient(0, 0, 0, VIEW_HEIGHT);
      sky.addColorStop(0, "#dff3ff");
      sky.addColorStop(0.28, "#b7def1");
      sky.addColorStop(0.64, "#91c9df");
      sky.addColorStop(1, "#74aec4");
      context.fillStyle = sky;
      context.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);

      const sunGlow = context.createRadialGradient(1040, 118, 8, 1040, 118, 150);
      sunGlow.addColorStop(0, "rgba(255, 248, 196, 0.92)");
      sunGlow.addColorStop(0.32, "rgba(255, 244, 193, 0.46)");
      sunGlow.addColorStop(1, "rgba(255, 244, 193, 0)");
      context.fillStyle = sunGlow;
      context.fillRect(890, 0, 300, 268);

      context.fillStyle = "#fff5b8";
      context.beginPath();
      context.arc(1040, 118, 42, 0, Math.PI * 2);
      context.fill();
    }

    drawCloud(context, baseX, baseY, scale, speed) {
      const driftWidth = VIEW_WIDTH + 220;
      const x = ((baseX + this.visualTime * speed) % driftWidth) - 110;
      const bob = Math.sin(this.visualTime * 0.35 + baseY) * 5;
      const y = baseY + bob;

      context.save();
      context.translate(x, y);
      context.scale(scale, scale);
      context.fillStyle = "#fdfefe";
      context.strokeStyle = "rgba(92, 145, 171, 0.12)";
      context.lineWidth = 4;

      context.beginPath();
      context.arc(-62, 10, 34, Math.PI * 0.85, Math.PI * 1.95);
      context.arc(-18, -4, 48, Math.PI, Math.PI * 1.92);
      context.arc(38, 7, 38, Math.PI, Math.PI * 1.9);
      context.arc(68, 16, 24, Math.PI * 1.05, Math.PI * 1.82);
      context.quadraticCurveTo(54, 48, -70, 42);
      context.closePath();
      context.fill();
      context.stroke();

      context.fillStyle = "rgba(195, 224, 236, 0.32)";
      context.beginPath();
      context.ellipse(-2, 39, 80, 9, 0, 0, Math.PI * 2);
      context.fill();
      context.restore();
    }

    drawDockPlatforms(context) {
      const platforms = [
        { x: 55, y: 560, width: 210, tilt: -0.025 },
        { x: 875, y: 610, width: 250, tilt: 0.018 },
        { x: 570, y: 520, width: 150, tilt: -0.012 }
      ];

      platforms.forEach((platform, index) => {
        const bob = Math.sin(this.visualTime * 0.72 + index * 1.8) * 6;
        const y = platform.y + bob;

        context.save();
        context.translate(platform.x + platform.width * 0.5, y);
        context.rotate(platform.tilt);
        context.translate(-platform.width * 0.5, 0);

        context.fillStyle = "rgba(56, 88, 111, 0.16)";
        context.beginPath();
        context.ellipse(platform.width * 0.5, 58, platform.width * 0.46, 14, 0, 0, Math.PI * 2);
        context.fill();

        context.fillStyle = "#f4cf96";
        context.strokeStyle = "#38586f";
        context.lineWidth = 5;
        context.beginPath();
        context.roundRect(0, 0, platform.width, 42, 12);
        context.fill();
        context.stroke();

        context.fillStyle = "#b7865a";
        context.fillRect(18, 42, 18, 58);
        context.fillRect(platform.width - 36, 42, 18, 58);
        context.strokeStyle = "#38586f";
        context.lineWidth = 4;
        context.strokeRect(18, 42, 18, 58);
        context.strokeRect(platform.width - 36, 42, 18, 58);

        context.fillStyle = "#fff8d8";
        for (let post = 40; post < platform.width - 30; post += 58) {
          context.beginPath();
          context.arc(post, 13, 4, 0, Math.PI * 2);
          context.fill();
        }
        context.restore();
      });
    }

    drawCartoonHook(context) {
      const originX = VIEW_WIDTH * 0.5;
      const originY = 0;
      const sway = Math.sin(this.elapsed * 2.2) * 18;
      const harpoonLength = 150 + this.harpoonPulse * 180;
      const endX = originX + sway;
      const endY = 145 + harpoonLength;

      context.save();
      context.lineCap = "round";
      context.strokeStyle = "#38586f";
      context.lineWidth = 7;
      context.beginPath();
      context.moveTo(originX, originY);
      context.quadraticCurveTo(originX + sway, 75, endX, endY);
      context.stroke();

      context.fillStyle = this.reelPulse > 0 ? "#ffd978" : "#ff9e91";
      context.strokeStyle = "#38586f";
      context.lineWidth = 6;
      context.beginPath();
      context.moveTo(endX - 18, endY - 10);
      context.lineTo(endX + 26, endY);
      context.lineTo(endX - 10, endY + 22);
      context.closePath();
      context.fill();
      context.stroke();
      context.restore();
    }

    loop(timestamp) {
      if (this.lastTimestamp === 0) {
        this.lastTimestamp = timestamp;
      }

      const deltaTime = Math.min((timestamp - this.lastTimestamp) / 1000, 0.05);
      this.lastTimestamp = timestamp;

      this.update(deltaTime);
      this.draw();
      this.frameRequest = requestAnimationFrame((nextTimestamp) => this.loop(nextTimestamp));
    }

    destroy() {
      cancelAnimationFrame(this.frameRequest);
      this.resizeObserver.disconnect();
    }
  }

  const canvas = document.querySelector("#game-canvas");
  if (canvas) {
    window.HarpoonCarillon = new HarpoonCarillonGame(canvas);
  }
})();
