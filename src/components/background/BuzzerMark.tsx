import { useEffect, useRef } from 'react';
import { useSiteSettings } from '@/context/SiteSettingsContext';
import { BUZZER_IMAGE } from '@/lib/siteSettings';

/** Told by the intro at the press: where the buzzer hangs, and how long until the page shows. */
export type BuzzerPressed = { x: number; y: number; size: number; delay: number };

/**
 * The buzzer as a watermark behind the page. When it is pressed in the intro, it leaves the wall and
 * settles here. Without the intro it is simply there.
 */
const BuzzerMark = () => {
  const { visibility, avatar } = useSiteSettings();
  const { kind, watermark, watermarkImage, watermarkOpacity, watermarkSize, watermarkPlace, buzzerImage } = avatar.ending;
  const mark = useRef<HTMLImageElement>(null);
  const shown = visibility.avatarIntro && kind === 'buzzer' && watermark;

  useEffect(() => {
    if (!shown) return undefined;
    const settle = (event: Event) => {
      const image = mark.current;
      if (!image?.animate) return;
      const { x, y, size, delay } = (event as CustomEvent<BuzzerPressed>).detail;
      const place = image.getBoundingClientRect();
      if (!place.width) return;
      const start = `translate(${x - (place.left + place.width / 2)}px, ${y - (place.top + place.height / 2)}px) scale(${size / place.width})`;
      image.animate(
        [{ transform: start, opacity: 1 }, { transform: start, opacity: 0.9, offset: 0.12 }, { transform: 'none', opacity: watermarkOpacity / 100 }],
        { duration: 3000, delay: delay * 1000, easing: 'cubic-bezier(0.45, 0, 0.15, 1)', fill: 'backwards' },
      );
    };
    window.addEventListener('buzzer-pressed', settle);
    return () => window.removeEventListener('buzzer-pressed', settle);
  }, [shown, watermarkOpacity]);

  if (!shown) return null;
  return (
    <div className="buzzer-mark" data-place={watermarkPlace} aria-hidden="true">
      <img ref={mark} src={watermarkImage || buzzerImage || BUZZER_IMAGE} alt="" style={{ width: `${watermarkSize}vmin`, opacity: watermarkOpacity / 100 }} />
    </div>
  );
};

export default BuzzerMark;
