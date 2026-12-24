import { useEffect, useRef, useState } from 'react';

const CustomCursor = () => {
  const dotRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const echo1Ref = useRef<HTMLDivElement>(null);
  const echo2Ref = useRef<HTMLDivElement>(null);

  const [isInside, setIsInside] = useState(false);
  const [isHovering, setIsHovering] = useState(false);

  const mouse = useRef({ x: -100, y: -100 });
  const dot = useRef({ x: -100, y: -100 });
  const ring = useRef({ x: -100, y: -100 });
  const echo1 = useRef({ x: -100, y: -100 });
  const echo2 = useRef({ x: -100, y: -100 });
  const angle = useRef(0);
  const raf = useRef<number>(0);

  // Touchscreen laptops have a mouse too, so what counts is the pointer that is moving, not whether
  // the screen can be touched. The normal arrow is hidden (html.own-cursor) only while this one shows.
  useEffect(() => {
    const root = document.documentElement;
    let shown = false;

    const show = (on: boolean) => {
      if (on === shown) return;
      shown = on;
      setIsInside(on);
      root.classList.toggle('own-cursor', on);
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        show(false);
        return;
      }
      mouse.current = { x: e.clientX, y: e.clientY };
      if (!shown) {
        // Start under the pointer instead of flying in from the corner.
        [dot, ring, echo1, echo2].forEach((part) => { part.current = { ...mouse.current }; });
      }
      show(true);
    };
    const onLeave = () => show(false);

    const onOver = (e: MouseEvent) => {
      const t = e.target;
      setIsHovering(t instanceof Element && !!t.closest('a, button, [role="button"], input, textarea, select, .cursor-hover'));
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onMove, { passive: true });
    window.addEventListener('blur', onLeave);
    document.documentElement.addEventListener('mouseleave', onLeave);
    document.addEventListener('mouseover', onOver);
    return () => {
      show(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onMove);
      window.removeEventListener('blur', onLeave);
      document.documentElement.removeEventListener('mouseleave', onLeave);
      document.removeEventListener('mouseover', onOver);
    };
  }, []);

  useEffect(() => {
    if (!isInside) return undefined;
    const animate = () => {
      // Linear interpolation (lerp) values for lagging effects
      // The dot marks the exact spot of a click, so it does not lag; the rest trails behind it.
      dot.current = mouse.current;

      ring.current.x += (mouse.current.x - ring.current.x) * 0.12;
      ring.current.y += (mouse.current.y - ring.current.y) * 0.12;

      echo1.current.x += (mouse.current.x - echo1.current.x) * 0.22;
      echo1.current.y += (mouse.current.y - echo1.current.y) * 0.22;

      echo2.current.x += (mouse.current.x - echo2.current.x) * 0.15;
      echo2.current.y += (mouse.current.y - echo2.current.y) * 0.15;

      // Spin HUD ring (faster on hover)
      angle.current += isHovering ? 4.0 : 0.8;

      if (dotRef.current) {
        dotRef.current.style.transform = `translate(${dot.current.x - 6}px, ${dot.current.y - 6}px)`;
      }

      if (ringRef.current) {
        // Adjust center depending on hovering size (hover is 50px, normal is 40px)
        const offset = isHovering ? 25 : 20;
        ringRef.current.style.transform = `translate(${ring.current.x - offset}px, ${ring.current.y - offset}px) rotate(${angle.current}deg)`;
      }

      if (echo1Ref.current) {
        echo1Ref.current.style.transform = `translate(${echo1.current.x - 3}px, ${echo1.current.y - 3}px)`;
      }

      if (echo2Ref.current) {
        echo2Ref.current.style.transform = `translate(${echo2.current.x - 2}px, ${echo2.current.y - 2}px)`;
      }

      raf.current = requestAnimationFrame(animate);
    };
    raf.current = requestAnimationFrame(animate);

    return () => cancelAnimationFrame(raf.current);
  }, [isInside, isHovering]);

  if (!isInside) return null;

  return (
    <>
      {/* The point itself: a light and a dark rim keep it visible on every colour under it */}
      <div ref={dotRef} className="fixed top-0 left-0 pointer-events-none z-[9999] will-change-transform">
        <div
          className={`h-3 w-3 rounded-full border-2 border-white transition-colors duration-200 ${isHovering ? 'bg-neon-purple' : 'bg-neon-cyan'}`}
          style={{ boxShadow: '0 0 0 1.5px rgb(0 0 0 / 0.75), 0 1px 5px rgb(0 0 0 / 0.4)' }}
        />
      </div>

      {/* Rotating Cybernetic HUD Ring */}
      <div
        ref={ringRef}
        className="fixed top-0 left-0 pointer-events-none z-[9998] will-change-transform transition-[width,height,color,filter] duration-300"
        style={{
          width: isHovering ? 50 : 40,
          height: isHovering ? 50 : 40,
          color: isHovering ? 'rgb(var(--neon-purple))' : 'rgb(var(--neon-cyan))',
          filter: 'drop-shadow(0 0 1px #fff) drop-shadow(0 0 1.5px #fff)',
        }}
      >
        {isHovering ? (
          // Hover State: Active Target Locking Sight
          <svg viewBox="0 0 50 50" className="w-full h-full">
            {/* 4 Corner Targeting brackets */}
            <path d="M 8,18 V 8 H 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            <path d="M 32,8 H 42 V 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            <path d="M 42,32 V 42 H 32" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            <path d="M 18,42 H 8 V 32" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            {/* Center target details */}
            <circle cx="25" cy="25" r="14" fill="none" stroke="currentColor" strokeWidth="0.75" strokeDasharray="3, 3" />
            <path d="M 25,18 V 22 M 25,28 V 32 M 18,25 H 22 M 28,25 H 32" fill="none" stroke="currentColor" strokeWidth="1" />
          </svg>
        ) : (
          // Normal State: Sci-Fi Diagnostic Sight
          <svg viewBox="0 0 40 40" className="w-full h-full">
            {/* Outer brackets */}
            <path d="M 6,13 V 6 H 13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            <path d="M 27,6 H 34 V 13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            <path d="M 34,27 V 34 H 27" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            <path d="M 13,34 H 6 V 27" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            {/* Inner Ring (dashed) */}
            <circle cx="20" cy="20" r="10" fill="none" stroke="currentColor" strokeWidth="0.8" strokeDasharray="4, 4" opacity="0.6" />
          </svg>
        )}
      </div>

      {/* Cybernetic Particle Tail - Echo 1 */}
      <div
        ref={echo1Ref}
        className="fixed top-0 left-0 pointer-events-none z-[9997] will-change-transform mix-blend-screen cursor-layer"
      >
        <div
          className="rounded-full bg-neon-cyan/50 shadow-[0_0_6px_rgba(3,233,244,0.3)]"
          style={{ width: 5, height: 5 }}
        />
      </div>

      {/* Cybernetic Particle Tail - Echo 2 */}
      <div
        ref={echo2Ref}
        className="fixed top-0 left-0 pointer-events-none z-[9996] will-change-transform mix-blend-screen cursor-layer"
      >
        <div
          className="rounded-full bg-neon-cyan/25 shadow-[0_0_4px_rgba(3,233,244,0.15)]"
          style={{ width: 3, height: 3 }}
        />
      </div>
    </>
  );
};

export default CustomCursor;

