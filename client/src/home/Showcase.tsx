import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import { ArrowDown, ArrowRight } from 'lucide-react';
import type { GameId } from '@xiangqi/shared';
import { GlassButton } from '@/components/liquid-glass/glass-button';
import { text, useText } from '../lib/i18n.ts';
import { GAME_PATH } from '../lib/paths.ts';
import { mainGlass } from '../ui/glass.ts';

/**
 * The games on the home page, in scroll order. Each gets a section on the left and a 3D piece on the right.
 * A new game adds an entry here and a builder in pieces.ts.
 */
export const SHOWCASE: GameId[] = ['xiangqi', 'chess'];

/**
 * Left: one screen per game, with its name and a Play button. Right: a sticky 3D stage.
 * Scrolling from one game to the next lifts the current piece away and raises the next one from below.
 */
export function Showcase() {
  const t = useText();
  const root = useRef<HTMLDivElement>(null);
  const stageHost = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cleanup = () => {};
    let cancelled = false;
    // three.js and GSAP load after the text is on screen, and only on this page.
    void Promise.all([import('gsap'), import('gsap/ScrollTrigger'), import('./stage.ts'), import('./pieces.ts')])
      .then(([{ gsap }, { ScrollTrigger }, { createStage }, { xiangqiPiece, chessPiece }]) => {
        if (cancelled || !root.current || !stageHost.current) return;
        gsap.registerPlugin(ScrollTrigger);
        const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
        const builders = { xiangqi: xiangqiPiece, chess: chessPiece } satisfies Record<GameId, unknown>;
        const stage = createStage(stageHost.current, SHOWCASE.map(g => builders[g]), still);
        const sections = [...root.current.querySelectorAll<HTMLElement>('.show')];

        const ctx = gsap.context(() => {
          const far = stage.offscreen();
          const turn = (i: number) => (i % 2 ? 0.6 : -0.5);
          stage.pieces.forEach((piece, i) => {
            piece.position.y = i === 0 ? 0 : -far;
            piece.rotation.set(0.12, turn(i), 0);
          });
          // The first piece rises in on load. This moves its inner group, which scrolling never touches.
          if (!still) gsap.from(stage.pieces[0]!.children[0]!.position, { y: -far, duration: 1.2, ease: 'power3.out' });

          // Between game k and k+1: while section k+1 scrolls up to the top, piece k rises out and piece k+1 rises in.
          // Every tween gives both ends, so scrolling back and forth always lands in the same place.
          for (let k = 0; k + 1 < stage.pieces.length; k++) {
            const out = stage.pieces[k]!, into = stage.pieces[k + 1]!;
            gsap.timeline({ scrollTrigger: { trigger: sections[k + 1], start: 'top bottom', end: 'top top', scrub: 0.8 } })
              // The old piece is mostly gone before the new one reaches the middle, so they barely overlap.
              .fromTo(out.position, { y: 0 }, { y: far, ease: 'power2.in', duration: 0.65, immediateRender: false }, 0)
              .fromTo(out.rotation, { x: 0.12, y: turn(k) }, { x: -0.6, y: turn(k) + 1.2, ease: 'none', duration: 0.65, immediateRender: false }, 0)
              .fromTo(into.position, { y: -far }, { y: 0, ease: 'power2.out', duration: 0.65, immediateRender: false }, 0.35)
              .fromTo(into.rotation, { x: 0.7 }, { x: 0.12, ease: 'power2.out', duration: 0.65, immediateRender: false }, 0.35);
          }
          // Each section's words arrive as it comes into view.
          for (const s of sections.slice(1)) {
            gsap.from(s.querySelectorAll('.reveal'), {
              y: 32, opacity: 0, stagger: 0.08, ease: 'power2.out',
              scrollTrigger: { trigger: s, start: 'top 75%', end: 'top 30%', scrub: 0.6 },
            });
          }
        }, root);
        cleanup = () => { ctx.revert(); stage.dispose(); };
      });
    return () => { cancelled = true; cleanup(); };
  }, []);

  return (
    <div className="showcase" ref={root}>
      <div className="stage3d" ref={stageHost} aria-hidden="true" />
      <div className="shows">
        {SHOWCASE.map((game, i) => {
          const g = text(game);
          return (
            <section key={game} className="show" aria-labelledby={`show-${game}`}>
              <p className="reveal count">{String(i + 1).padStart(2, '0')} / {String(SHOWCASE.length).padStart(2, '0')}</p>
              <h2 className="reveal" id={`show-${game}`}>{g.title}</h2>
              <p className="reveal note">{g.pitch}</p>
              <div className="reveal">
                <GlassButton asChild material="tinted" size="lg" className={mainGlass} icon={<ArrowRight />}>
                  <Link to={GAME_PATH[game]}>{t.play}</Link>
                </GlassButton>
              </div>
              {i === 0 && <p className="more"><ArrowDown aria-hidden="true" />{t.scrollMore}</p>}
            </section>
          );
        })}
      </div>
    </div>
  );
}
