import { useEffect, useRef } from 'react';
import { BookOpen } from 'lucide-react';
import { MENU_BG_URL, toFullResUrl } from '../data/storyData';
import { ResilientImage } from './ResilientImage';

interface MainMenuScreenProps {
  onStart: () => void;
}

interface Snowflake {
  x: number;
  y: number;
  r: number;
  v: number;
  d: number;
}

export function MainMenuScreen({ onStart }: MainMenuScreenProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let flakes: Snowflake[] = [];
    let rafId = 0;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      flakes = Array.from({ length: 90 }, () => ({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        r: 1 + Math.random() * 2.2,
        v: 0.4 + Math.random() * 0.9,
        d: (Math.random() - 0.5) * 0.4,
      }));
    };

    resize();
    window.addEventListener('resize', resize);

    const drawStatic = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = 'rgba(235, 244, 255, 0.65)';
      for (const f of flakes) {
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    if (prefersReducedMotion) {
      drawStatic();
    } else {
      const tick = () => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = 'rgba(235, 244, 255, 0.72)';
        for (const f of flakes) {
          f.y += f.v;
          f.x += f.d;
          if (f.y > canvas.height) {
            f.y = -4;
            f.x = Math.random() * canvas.width;
          }
          if (f.x > canvas.width + 6) f.x = -6;
          if (f.x < -6) f.x = canvas.width + 6;
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
          ctx.fill();
        }
        rafId = window.requestAnimationFrame(tick);
      };
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      window.removeEventListener('resize', resize);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <section
      id="screen-menu"
      className="relative min-h-screen w-full flex flex-col justify-between overflow-hidden animate-screen-in"
    >
      <ResilientImage
        src={toFullResUrl(MENU_BG_URL)}
        fallbackSrc={MENU_BG_URL}
        alt="Snowy European Christmas town at night"
        fallbackTitle="Christmas City at Night"
        className="absolute inset-0 w-full h-full object-cover object-center"
      />

      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="absolute inset-0 w-full h-full pointer-events-none z-10"
      />

      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-dark-surface-container-lowest via-dark-surface-container-lowest/55 to-dark-surface-container-lowest/30 z-10"
      />

      <header className="relative z-20 flex flex-wrap items-center justify-between gap-gutter-sm px-gutter-md md:px-gutter-xl pt-gutter-lg">
        <span className="text-label-sm text-dark-on-surface-variant tracking-widest uppercase bg-dark-surface-container-lowest/80 px-gutter-sm py-gutter-xs rounded-full whitespace-nowrap">
          ISSUE NO. 01 • CHRISTMAS EVE, 11:00 PM
        </span>
        <span className="text-label-sm text-dark-primary tracking-widest uppercase bg-dark-surface-container-lowest/80 px-gutter-sm py-gutter-xs rounded-full whitespace-nowrap">
          AN INTERACTIVE GRAPHIC NOVEL &amp; 3D ADVENTURE
        </span>
      </header>

      <main className="relative z-20 flex flex-col items-center text-center px-gutter-lg pb-gutter-xl pt-gutter-xl max-w-4xl mx-auto">
        <span className="inline-flex items-center px-gutter-md py-gutter-xs rounded-full bg-dark-secondary-container text-dark-on-secondary-container mb-gutter-md shadow-lg">
          <span className="text-label-sm tracking-widest uppercase">WINTER EDITION</span>
        </span>

        <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-dark-on-surface tracking-tight text-balance mb-gutter-sm drop-shadow-lg">
          THORAN &amp; IRUMBU MAN:
          <br />
          THE GREAT SOCK DISASTER
        </h1>

        <p className="text-body-md text-dark-on-surface-variant max-w-xl text-pretty mb-gutter-lg">
          When an overly literal North Pole AI decides humanity needs nothing but socks, two
          unlikely heroes must save Christmas Eve.
        </p>

        <button
          id="btn-start"
          type="button"
          onClick={onStart}
          className="inline-flex items-center justify-center gap-gutter-sm px-gutter-xl py-gutter-md rounded-full bg-dark-primary text-dark-on-primary shadow-2xl transition-transform duration-state-change hover:scale-105 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-dark-primary"
        >
          <BookOpen className="w-5 h-5" aria-hidden="true" />
          <span className="font-headline text-title-md tracking-wide uppercase">START</span>
        </button>
      </main>

      <footer className="relative z-20 text-center pb-gutter-md px-gutter-md">
        <span className="text-label-sm text-dark-on-surface-variant">
          CHAPTER I: CHRISTMAS CITY • GRAPHIC NOVEL PROLOGUE
        </span>
      </footer>
    </section>
  );
}
