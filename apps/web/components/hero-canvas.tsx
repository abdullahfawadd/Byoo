"use client";

import { useEffect, useRef } from "react";

type Node3D = {
  x: number;
  y: number;
  z: number;
  baseAngle: number;
  radius: number;
  layer: number;
  size: number;
  active: boolean;
  pulseOffset: number;
};

export function HeroCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reducedMotion = motionQuery.matches;
    const onMotionChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
    };
    motionQuery.addEventListener("change", onMotionChange);

    // Build a deterministic 3D orbital lattice representing Islamabad sectors & households
    const nodes: Node3D[] = [];
    const rings = [
      { count: 8, radius: 115, y: 12 },
      { count: 14, radius: 195, y: -10 },
      { count: 18, radius: 280, y: 18 },
    ];
    rings.forEach((ring, layer) => {
      for (let i = 0; i < ring.count; i++) {
        const angle = (i / ring.count) * Math.PI * 2 + layer * 0.42;
        const wobble = Math.sin(i * 2.3 + layer) * 18;
        nodes.push({
          x: Math.cos(angle) * (ring.radius + wobble),
          y: ring.y + Math.cos(i * 1.7 + layer) * 26,
          z: Math.sin(angle) * (ring.radius + wobble),
          baseAngle: angle,
          radius: ring.radius + wobble,
          layer,
          size: layer === 0 ? 4.2 : layer === 1 ? 3.2 : 2.4,
          active: (i + layer) % 3 === 0,
          pulseOffset: (i * 0.27 + layer * 0.5) % 1,
        });
      }
    });

    let width = 0;
    let height = 0;
    let dpr = 1;
    let pointerX = 0;
    let pointerY = 0;
    let targetX = 0;
    let targetY = 0;
    let frameId = 0;
    const startTime = performance.now();

    function resize() {
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
    }

    function onPointerMove(e: PointerEvent) {
      if (reducedMotion || !canvas) return;
      const rect = canvas.getBoundingClientRect();
      targetX = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
      targetY = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
    }

    function isDarkTheme() {
      const theme = document.documentElement.dataset.theme;
      if (theme === "dark") return true;
      if (theme === "light") return false;
      return window.matchMedia("(prefers-color-scheme: dark)").matches;
    }

    function draw(now: number) {
      if (!ctx) return;
      const elapsed = reducedMotion ? 0 : (now - startTime) * 0.001;
      pointerX += (targetX - pointerX) * 0.05;
      pointerY += (targetY - pointerY) * 0.05;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      const dark = isDarkTheme();
      const cx = width * 0.5;
      const cy = height * 0.52;
      const fov = Math.min(width, height) * 0.92 + 240;
      const scaleFactor = Math.min(width / 760, 1.25);

      const rotY = elapsed * 0.14 + pointerX * 0.28;
      const rotX = 0.34 + pointerY * 0.16;
      const cosY = Math.cos(rotY);
      const sinY = Math.sin(rotY);
      const cosX = Math.cos(rotX);
      const sinX = Math.sin(rotX);

      function project(x: number, y: number, z: number) {
        const sx = x * scaleFactor;
        const sy = y * scaleFactor;
        const sz = z * scaleFactor;
        const rx = sx * cosY - sz * sinY;
        const rz = sx * sinY + sz * cosY;
        const ry = sy * cosX - rz * sinX;
        const rz2 = sy * sinX + rz * cosX;
        const depth = fov / (fov + rz2 + 320);
        return {
          x: cx + rx * depth,
          y: cy + ry * depth,
          depth,
          z: rz2,
        };
      }

      // Draw subtle orbital radius rings
      const ringRadii = [115, 195, 280];
      ringRadii.forEach((r, idx) => {
        ctx.beginPath();
        const steps = 64;
        for (let i = 0; i <= steps; i++) {
          const a = (i / steps) * Math.PI * 2;
          const p = project(Math.cos(a) * r, idx === 1 ? -10 : 12, Math.sin(a) * r);
          if (i === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        }
        ctx.strokeStyle = dark
          ? `rgba(147, 180, 255, ${0.14 - idx * 0.03})`
          : `rgba(37, 78, 219, ${0.13 - idx * 0.03})`;
        ctx.lineWidth = 1;
        ctx.stroke();
      });

      const hub = project(0, 0, 0);

      // Project all nodes and depth-sort back to front
      const projected = nodes
        .map((node) => {
          const bob = reducedMotion ? 0 : Math.sin(elapsed * 1.4 + node.pulseOffset * 6.28) * 5;
          const p = project(node.x, node.y + bob, node.z);
          return { node, ...p };
        })
        .sort((a, b) => b.z - a.z);

      // Draw connecting arcs and traveling pledge pulses for active nodes
      for (const item of projected) {
        if (!item.node.active) continue;
        const alpha = Math.max(0.08, Math.min(0.42, item.depth * 0.45));
        const ctrlX = (item.x + hub.x) * 0.5;
        const ctrlY = (item.y + hub.y) * 0.5 - 32 * item.depth;

        ctx.beginPath();
        ctx.moveTo(item.x, item.y);
        ctx.quadraticCurveTo(ctrlX, ctrlY, hub.x, hub.y);
        ctx.strokeStyle = dark
          ? `rgba(147, 180, 255, ${alpha})`
          : `rgba(37, 78, 219, ${alpha * 0.9})`;
        ctx.lineWidth = 1.1 * item.depth;
        ctx.stroke();

        // Traveling pulse packet toward the central hub
        if (!reducedMotion) {
          const t = (elapsed * 0.42 + item.node.pulseOffset) % 1;
          const inv = 1 - t;
          const px = inv * inv * item.x + 2 * inv * t * ctrlX + t * t * hub.x;
          const py = inv * inv * item.y + 2 * inv * t * ctrlY + t * t * hub.y;
          ctx.beginPath();
          ctx.arc(px, py, 2.4 * item.depth, 0, Math.PI * 2);
          ctx.fillStyle = dark ? "#f0a994" : "#254edb";
          ctx.fill();
        }
      }

      // Draw central glowing Islamabad Hub core
      const hubGlow = ctx.createRadialGradient(hub.x, hub.y, 2, hub.x, hub.y, 44 * hub.depth);
      if (dark) {
        hubGlow.addColorStop(0, "rgba(147, 180, 255, 0.72)");
        hubGlow.addColorStop(0.45, "rgba(240, 169, 148, 0.22)");
        hubGlow.addColorStop(1, "rgba(147, 180, 255, 0)");
      } else {
        hubGlow.addColorStop(0, "rgba(37, 78, 219, 0.52)");
        hubGlow.addColorStop(0.5, "rgba(240, 169, 148, 0.24)");
        hubGlow.addColorStop(1, "rgba(37, 78, 219, 0)");
      }
      ctx.beginPath();
      ctx.arc(hub.x, hub.y, 44 * hub.depth, 0, Math.PI * 2);
      ctx.fillStyle = hubGlow;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(hub.x, hub.y, 7.5 * hub.depth, 0, Math.PI * 2);
      ctx.fillStyle = dark ? "#f3f5fa" : "#254edb";
      ctx.fill();

      // Draw depth-sorted household nodes
      for (const item of projected) {
        const radius = item.node.size * item.depth;
        const opacity = Math.max(0.22, Math.min(0.95, item.depth * 0.95));
        ctx.beginPath();
        ctx.arc(item.x, item.y, radius, 0, Math.PI * 2);
        if (item.node.active) {
          ctx.fillStyle = dark
            ? `rgba(240, 169, 148, ${opacity})`
            : `rgba(37, 78, 219, ${opacity})`;
        } else {
          ctx.fillStyle = dark
            ? `rgba(154, 163, 184, ${opacity * 0.6})`
            : `rgba(82, 90, 107, ${opacity * 0.45})`;
        }
        ctx.fill();
      }

      ctx.restore();
      if (!reducedMotion) {
        frameId = requestAnimationFrame(draw);
      }
    }

    resize();
    frameId = requestAnimationFrame(draw);
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    const themeHandler = () => {
      if (reducedMotion) draw(performance.now());
    };
    window.addEventListener("byoo-theme", themeHandler);

    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("byoo-theme", themeHandler);
      motionQuery.removeEventListener("change", onMotionChange);
    };
  }, []);

  return <canvas ref={canvasRef} className="hero-canvas" aria-hidden="true" />;
}
