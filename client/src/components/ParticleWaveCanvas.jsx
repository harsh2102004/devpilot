import React, { useEffect, useRef } from 'react';

const ParticleWaveCanvas = () => {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let animId;
    let time = 0;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      canvas.width = parent.clientWidth;
      canvas.height = parent.clientHeight;
    };

    resize();
    window.addEventListener('resize', resize);

    const cols = 64;
    const rows = 26;

    const draw = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const isLight = document.documentElement.getAttribute('data-theme') === 'light';
      time += 0.015;

      for (let i = 0; i < cols; i++) {
        const nx = i / (cols - 1);
        for (let j = 0; j < rows; j++) {
          const ny = j / (rows - 1);

          // Flowing pinched wave geometry inspired by LangChain hero
          const wave1 = Math.sin(nx * 5.2 + time + ny * 1.8);
          const wave2 = Math.cos(nx * 3.1 - time * 0.8 + ny * 2.5);
          const pinch = Math.sin(nx * Math.PI * 1.35 + 0.4);
          const spread = (ny - 0.5) * (0.35 + 0.65 * Math.abs(pinch));

          const x = nx * w;
          const y = h * 0.56 + spread * h * 0.65 + (wave1 * 26 + wave2 * 18) * (0.4 + nx * 0.7);

          const alpha = (0.15 + 0.55 * Math.abs(pinch)) * (0.3 + 0.7 * nx);
          const radius = 1 + 1.1 * Math.abs(wave1 * 0.5 + 0.5);

          ctx.beginPath();
          ctx.arc(x, y, radius, 0, Math.PI * 2);
          ctx.fillStyle = isLight
            ? `rgba(234, 88, 12, ${alpha * 0.45})`
            : `rgba(249, 115, 22, ${alpha * 0.85})`;
          ctx.fill();
        }
      }

      animId = requestAnimationFrame(draw);
    };

    draw();
    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return <canvas ref={canvasRef} className="lc-particle-canvas" aria-hidden="true" />;
};

export default ParticleWaveCanvas;
