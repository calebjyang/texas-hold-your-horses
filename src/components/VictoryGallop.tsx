import React, { useEffect, useRef } from 'react';

const TAU = Math.PI * 2;
const duration = 4700;
const herd = [
  { delay: 240, lane: .39, scale: .66, coat: '#62547c', light: '#d9caef' },
  { delay: 550, lane: .47, scale: .79, coat: '#3e435f', light: '#afdee8' },
  { delay: 850, lane: .63, scale: .94, coat: '#473244', light: '#ffcda6' },
  { delay: 0, lane: .55, scale: 1.13, coat: '#201f32', light: '#ffdc8a' },
];

// Side-on silhouette, with the four limbs drawn independently behind and in front.
const body = new Path2D('M-58 -13 Q-47 -39 -20 -35 Q4 -30 18 -34 Q35 -43 43 -62 L49 -73 L51 -63 L59 -71 L58 -60 Q66 -57 66 -50 L81 -40 Q84 -33 76 -31 L60 -37 Q53 -33 49 -37 Q43 -29 38 -11 Q34 4 18 5 Q-2 3 -18 0 Q-32 -2 -43 5 Q-61 8 -58 -13Z');
const mane = new Path2D('M48 -65 Q32 -64 24 -52 L12 -47 L25 -49 L8 -37 Q26 -39 36 -48 L27 -36 Q44 -44 49 -59Z');

const highlights = new Path2D('M-55 -22 Q-45 -39 -21 -33 M57 -47 Q62 -45 66 -44');

function leg(c: CanvasRenderingContext2D, x: number, front: boolean, stride: number, color: string) {
  // At phase zero the hoof is down and sweeping back beneath the right-facing horse.
  const reach = -Math.sin(stride);
  const tuck = (1 - Math.cos(stride)) / 2;
  const kneeX = x + (front ? 19 : 24) * reach + (front ? 7 : 0);
  const kneeY = 14 - 8 * tuck;
  const ankleX = kneeX + 19 * reach - (front ? 22 : 15) * tuck;
  const ankleY = kneeY + 23 - 18 * tuck;
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(x - 8, -13);
  c.quadraticCurveTo(x - 9, 1, kneeX - 3, kneeY);
  c.lineTo(ankleX - 2, ankleY);
  c.lineTo(ankleX - 3, ankleY + 5);
  c.lineTo(ankleX + 5, ankleY + 5);
  c.lineTo(ankleX + 2, ankleY - 1);
  c.lineTo(kneeX + 4, kneeY);
  c.quadraticCurveTo(x + 11, 2, x + 8, -13);
  c.fill();
}

function drawHorse(c: CanvasRenderingContext2D, stride: number, coat: string, light: string) {
  c.rotate(.042 * Math.cos(stride));
  leg(c, -43, false, stride + .68, '#302d40');
  leg(c, 23, true, stride + 3.7, '#302d40');
  const flick = 6 * Math.sin(stride);
  c.fillStyle = coat;
  c.beginPath();
  c.moveTo(-48, -31);
  c.bezierCurveTo(-70, -40, -70, -11 + flick, -99, -20 + flick);
  c.quadraticCurveTo(-80, -5 + flick, -65, -17);
  c.quadraticCurveTo(-75, -5, -83, -8 + flick);
  c.quadraticCurveTo(-64, 0, -52, -17);
  c.fill();
  c.fill(body);
  leg(c, -44, false, stride, coat);
  leg(c, 24, true, stride + Math.PI, coat);
  c.fillStyle = light;
  c.fill(mane);
  c.strokeStyle = light;
  c.lineWidth = 1.7;
  c.stroke(highlights);
  c.fillRect(60, -53, 2.4, 2.4);
}

// Deterministic particle variation keeps each point on a continuous trajectory.
const sparks = Array.from({ length: 68 }, (_, i) => ({
  offset: (i * .618034) % 1,
  lift: Math.sin(i * 48.3),
  size: 1.1 + (i * .73) % 2.7,
  star: i % 5 === 0,
}));

export default function VictoryGallop() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const element = canvas.current;
    const c = element?.getContext('2d');
    if (!element || !c) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (motion.matches) return;
    const start = performance.now();
    let frame = 0;
    function stop() {
      cancelAnimationFrame(frame);
      element!.hidden = true;
    }
    function paint(now: number) {
      const t = now - start;
      if (t >= duration || motion.matches) { stop(); return; }
      const w = window.innerWidth, h = window.innerHeight;
      const pixelRatio = Math.min(devicePixelRatio, 2);
      if (element!.width !== Math.round(w * pixelRatio) || element!.height !== Math.round(h * pixelRatio)) {
        element!.width = Math.round(w * pixelRatio);
        element!.height = Math.round(h * pixelRatio);
      }
      const ctx = c!;
      ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const fade = Math.min(1, t / 350, (duration - t) / 500);
      const veil = ctx.createLinearGradient(0, h * .13, 0, h * .85);
      veil.addColorStop(0, 'transparent');
      veil.addColorStop(.52, 'rgba(29,22,53,' + .53 * fade + ')');
      veil.addColorStop(1, 'transparent');
      ctx.fillStyle = veil;
      ctx.fillRect(0, 0, w, h);
      herd.forEach(({delay, lane, scale, coat, light}, i) => {
        const age = t - delay;
        if (age < 0) return;
        const s = Math.min(w / 690, h / 450, 1.8) * scale;
        const progress = age / 3150;
        const x = -125 * s + progress * (w + 330 * s);
        const pathY = h * (lane - .075 * Math.sin(progress * Math.PI));
        const stride = age / 490 * TAU + i;
        ctx.fillStyle = light;
        for (const p of sparks) {
          const life = (age / 870 + p.offset) % 1;
          const px = x - (55 + life * 240) * s;
          const py = pathY + (24 + life * (p.lift * 52 - 15) + 5 * Math.sin(stride - life * 10)) * s;
          const r = p.size * s * (1 - life);
          ctx.globalAlpha = (1 - life) * fade;
          ctx.beginPath();
          if (p.star) {
            ctx.moveTo(px, py - 2.5*r); ctx.lineTo(px+r*.5, py-r*.5);
            ctx.lineTo(px+2*r, py); ctx.lineTo(px+r*.5, py+r*.5);
            ctx.lineTo(px, py+2.5*r); ctx.lineTo(px-r*.5, py+r*.5);
            ctx.lineTo(px-2*r, py); ctx.lineTo(px-r*.5, py-r*.5);
          } else ctx.arc(px, py, r, 0, TAU);
          ctx.fill();
        }
        ctx.globalAlpha = fade;
        ctx.save();
        ctx.translate(x, pathY - (1 + Math.cos(stride)) * 3.8 * s);
        ctx.scale(s, s);
        drawHorse(ctx, stride, coat, light);
        ctx.restore();
        ctx.globalAlpha = 1;
      });
      frame = requestAnimationFrame(paint);
    }
    frame = requestAnimationFrame(paint);
    motion.addEventListener('change', stop);
    return () => { cancelAnimationFrame(frame); motion.removeEventListener('change', stop); };
  }, []);
  return <canvas className="victory-gallop" ref={canvas} aria-hidden="true"/>;
}
