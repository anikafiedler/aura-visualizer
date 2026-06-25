import { useEffect, useRef } from "react";
import p5 from "p5";

export default function ProjectionCanvas({
  atmosphere,
  controls,
  isFullscreen = false
}) {
  const containerRef = useRef(null);

  useEffect(() => {
    if (!atmosphere) return;

    const sketch = (p) => {
      let particles = [];

      p.setup = () => {
        const scores = getScores(atmosphere);
        const visualControls = getControls(controls);
        const width = isFullscreen ? window.innerWidth : 700;
        const height = isFullscreen ? window.innerHeight : 400;
        const patternMultiplier = visualControls.pattern === "dense" ? 1.5 : 1;
        const particleCount = Math.round(
          (70 + scores.energy * 90 + (atmosphere.density || 0.5) * 40) *
            patternMultiplier
        );

        const canvas = p.createCanvas(width, height);

        canvas.style("display", "block");
        canvas.style("position", isFullscreen ? "fixed" : "static");
        canvas.style("top", isFullscreen ? "0" : "auto");
        canvas.style("left", isFullscreen ? "0" : "auto");
        canvas.style("margin", "0");
        canvas.style("padding", "0");
        canvas.style("z-index", isFullscreen ? "0" : "auto");

        particles = Array.from({ length: particleCount }, () => ({
          x: p.random(p.width),
          y: p.random(p.height),
          r: p.random(3, 12 + scores.energy * 12),
          angle: p.random(p.TWO_PI),
          speed: p.random(0.5, 1.4 + scores.danceability * 2.2),
          offset: p.random(1000)
        }));
      };

      p.draw = () => {
        const scores = getScores(atmosphere);
        const visualControls = getControls(controls);
        const fade = visualControls.pattern === "chaotic" ? 12 : 20;
        p.background(5, 5, 10, fade + scores.energy * 35);

        if (visualControls.shapeStyle === "liquid") {
          drawLiquidFlow(p, particles, atmosphere, visualControls);
        } else if (visualControls.shapeStyle === "geometry") {
          drawGenerativeGeometry(p, atmosphere, visualControls);
        } else if (visualControls.shapeStyle === "organic") {
          drawRibbonWaves(p, atmosphere, visualControls);
        } else {
          drawParticleUniverse(p, particles, atmosphere, visualControls);
        }
      };

      p.windowResized = () => {
        if (isFullscreen) {
          p.resizeCanvas(
            window.innerWidth,
            window.innerHeight
          );
        } else {
          p.resizeCanvas(700, 400);
        }
      };
    };

    const p5Instance = new p5(sketch, containerRef.current);

    return () => {
      p5Instance.remove();
    };
  }, [atmosphere, controls, isFullscreen]);

  return (
    <div
      className={`projection-canvas${isFullscreen ? " projection-canvas--fullscreen" : ""}`}
      ref={containerRef}
    />
  );
}

function drawParticleUniverse(p, particles, atmosphere, controls) {
  const scores = getScores(atmosphere);
  const visualColor = getVisualColor(atmosphere, controls);
  const speed = atmosphere.speed || 0.8;
  const pulse =
    1 +
    Math.sin(p.frameCount * scores.danceability * 0.2) * scores.energy;

  particles.forEach((particle) => {
    const chaos =
      controls.pattern === "chaotic"
        ? Math.sin(p.frameCount * 0.03 + particle.offset)
        : 0;
    particle.y -= particle.speed * speed * (2 + scores.energy * 4);
    particle.x += chaos * scores.energy * 2;

    if (particle.y < -20) {
      particle.y = p.height + 20;
      particle.x = p.random(p.width);
    }

    p.noStroke();
    p.fill(colorWithAlpha(p, visualColor, 120 + scores.valence * 135));
    p.circle(particle.x, particle.y, Math.max(2, particle.r * pulse * 0.75));

    if (controls.pattern === "symmetric") {
      p.fill(colorWithAlpha(p, visualColor, 70 + scores.valence * 80));
      p.circle(p.width - particle.x, particle.y, Math.max(2, particle.r * 0.55));
    }
  });
}

function drawLiquidFlow(p, particles, atmosphere, controls) {
  const scores = getScores(atmosphere);
  const visualColor = getVisualColor(atmosphere, controls);

  p.noStroke();

  particles.slice(0, 54).forEach((particle, index) => {
    const time = p.frameCount * (0.004 + scores.danceability * 0.01);
    const noise = p.noise(index * 0.08, time + particle.offset);
    const radius = 70 + scores.energy * 190 + noise * 120;
    const x =
      p.width / 2 +
      Math.cos(p.TWO_PI * noise + particle.angle) * radius * 0.95;
    const y =
      p.height / 2 +
      Math.sin(p.TWO_PI * noise + particle.angle) * radius * 0.58;
    const size =
      80 +
      Math.sin(p.frameCount * scores.danceability * 0.03 + index) *
        scores.energy *
        42;

    p.fill(colorWithAlpha(p, visualColor, 18 + scores.valence * 46));
    p.circle(x, y, size);
  });
}

function drawRibbonWaves(p, atmosphere, controls) {
  const scores = getScores(atmosphere);
  const visualColor = getVisualColor(atmosphere, controls);
  const waveCount = controls.pattern === "dense" ? 12 : 7;
  p.noFill();

  for (let ribbon = 0; ribbon < waveCount; ribbon += 1) {
    const yBase = (p.height / (waveCount + 1)) * (ribbon + 1);
    const phase = p.frameCount * (0.01 + scores.danceability * 0.05) + ribbon;

    p.beginShape();
    p.stroke(colorWithAlpha(p, visualColor, 70 + scores.valence * 135));
    p.strokeWeight(1.5 + scores.energy * 4);

    for (let x = -40; x <= p.width + 40; x += 18) {
      const y =
        yBase +
        Math.sin(x * 0.012 + phase) * (22 + scores.energy * 76) +
        Math.sin(x * 0.026 - phase * 0.7) * (8 + scores.valence * 28);
      p.curveVertex(x, y);
    }

    p.endShape();
  }
}

function drawGenerativeGeometry(p, atmosphere, controls) {
  const scores = getScores(atmosphere);
  const visualColor = getVisualColor(atmosphere, controls);
  const pulse =
    1 +
    Math.sin(p.frameCount * scores.danceability * 0.14) * scores.energy * 0.8;
  const segments = controls.pattern === "dense" ? 48 : 32;
  const rings = controls.pattern === "symmetric" ? 5 : 3;

  p.push();
  p.translate(p.width / 2, p.height / 2);

  for (let ring = 0; ring < rings; ring += 1) {
    p.push();
    p.rotate(p.frameCount * 0.002 * (ring + 1));

    for (let i = 0; i < segments; i += 1) {
      p.rotate(p.TWO_PI / segments);

      const length =
        48 +
        ring * 48 +
        Math.sin(p.frameCount * 0.025 + i) * (30 + scores.energy * 58);

      p.stroke(colorWithAlpha(p, visualColor, 80 + scores.valence * 130));
      p.strokeWeight(1 + scores.energy * 2.4);
      p.line(24 + ring * 16, 0, length * pulse, 0);

      p.noFill();
      p.circle(length * pulse, 0, 5 + scores.energy * 10);
    }

    p.pop();
  }

  p.pop();
}

function getScores(atmosphere) {
  const scores = atmosphere?.scores || {};

  return {
    energy: scores.energy ?? 0.5,
    valence: scores.valence ?? 0.5,
    danceability: scores.danceability ?? 0.5
  };
}

function getControls(controls) {
  return {
    colorTheme: controls?.colorTheme || "neon",
    shapeStyle: controls?.shapeStyle || "particles",
    pattern: controls?.pattern || "soft"
  };
}

function getVisualColor(atmosphere, controls) {
  if (controls.colorTheme === "ocean") return "#44FFD2";
  if (controls.colorTheme === "sunset") return "#FF9B54";
  if (controls.colorTheme === "mono") return "#F5F5F5";
  return atmosphere.color;
}

function colorWithAlpha(p, color, alpha) {
  const parsedColor = p.color(color);
  parsedColor.setAlpha(alpha);
  return parsedColor;
}
