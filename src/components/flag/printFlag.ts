import iLogo from '@/assets/i-logo.svg';
import type { FlagCounts, FlagOptions, FlagSlide } from '@/lib/flagSettings';

// Prints one face of the flag on a canvas. Pictures and videos lie under this print, in the shader.

export const PRINT = { width: 1024, height: 1280 };
const EDGE = 74;
const FONT = "'Poppins', 'Inter', system-ui, sans-serif";

const pictures = new Map<string, Promise<HTMLImageElement | null>>();
export const loadPicture = (src: string) => {
  const known = pictures.get(src);
  if (known) return known;
  const loading = new Promise<HTMLImageElement | null>((done) => {
    const image = new Image();
    if (/^https:/i.test(src)) image.crossOrigin = 'anonymous';
    image.onload = () => done(image);
    image.onerror = () => {
      pictures.delete(src);
      done(null);
    };
    image.src = src;
  });
  pictures.set(src, loading);
  return loading;
};

export const numbersOf = (slide: FlagSlide, counts: FlagCounts) =>
  slide.numbers
    .map((item) => ({ label: item.label, value: item.source === 'typed' ? item.value : counts?.[item.source] ?? '' }))
    .filter((item) => item.value.trim());

/** The words of a face, for screen readers. */
export const wordsOf = (slide: FlagSlide, counts: FlagCounts) =>
  [slide.title, slide.subtitle, ...slide.items, ...numbersOf(slide, counts).map((item) => `${item.value} ${item.label}`), slide.footer].filter((line) => line.trim()).join('. ');

export const printSlide = async (slide: FlagSlide, flag: FlagOptions, counts: FlagCounts): Promise<HTMLCanvasElement> => {
  const canvas = document.createElement('canvas');
  canvas.width = PRINT.width;
  canvas.height = PRINT.height;
  const pen = canvas.getContext('2d');
  if (!pen) return canvas;
  const [logo] = await Promise.all([
    slide.showLogo ? loadPicture(flag.logo || iLogo).then((image) => image ?? loadPicture(iLogo)) : null,
    ...['800 80px Poppins', '600 40px Poppins'].map((font) => document.fonts?.load(font).catch(() => [])),
  ]);

  const room = PRINT.width - EDGE * 2;
  /** Sets the largest font, up to `size`, that lets the words fit in `width`. */
  const fit = (words: string, weight: number, size: number, width: number) => {
    pen.font = `${weight} ${size}px ${FONT}`;
    const wide = pen.measureText(words).width;
    const used = wide > width ? (size * width) / wide : size;
    pen.font = `${weight} ${used}px ${FONT}`;
    return used;
  };

  const numbers = numbersOf(slide, counts);
  const items = slide.items.filter((item) => item.trim());
  const columns = items.length > 7 ? 2 : 1;
  const rows = Math.ceil(items.length / columns);
  const has = { title: !!slide.title.trim(), subtitle: !!slide.subtitle.trim(), footer: !!slide.footer.trim() };

  // Every part asks for its height; then all of them shrink or grow together to fill the cloth.
  const want = {
    logo: logo ? (PRINT.height * slide.logoSize) / 100 : 0,
    title: has.title ? 150 : 0,
    subtitle: has.subtitle ? 66 : 0,
    items: rows * (columns === 2 ? 66 : 84),
    numbers: numbers.length ? 158 : 0,
    footer: has.footer ? 96 : 0,
  };
  const parts = Object.values(want).filter(Boolean);
  if (!parts.length) return canvas;
  const gap = 24;
  const free = PRINT.height - EDGE * 1.5 - gap * (parts.length - 1);
  const wanted = parts.reduce((sum, part) => sum + part, 0);
  const scale = Math.min(1.18, free / wanted);
  const over = slide.background !== 'cloth';
  const total = wanted * scale + gap * (parts.length - 1);
  // On a picture the words stand at the bottom; on plain cloth they are centred.
  let y = over && !logo ? PRINT.height - EDGE * 0.75 - total : (PRINT.height - total) / 2;

  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  if (over) {
    pen.shadowColor = 'rgba(0,0,0,0.75)';
    pen.shadowBlur = 18;
  }
  const middle = PRINT.width / 2;
  const next = (height: number) => {
    const top = y;
    y += height * scale + gap;
    return { top, height: height * scale, centre: top + (height * scale) / 2 };
  };

  if (logo) {
    const place = next(want.logo);
    const ratio = (logo.naturalWidth || 1) / (logo.naturalHeight || 1);
    const height = Math.min(place.height, room / ratio);
    pen.drawImage(logo, middle - (height * ratio) / 2, place.centre - height / 2, height * ratio, height);
  }
  if (has.title) {
    const place = next(want.title);
    pen.fillStyle = flag.accent;
    fit(slide.title, 800, place.height * 0.92, room);
    pen.fillText(slide.title, middle, place.centre);
  }
  if (has.subtitle) {
    const place = next(want.subtitle);
    pen.fillStyle = flag.ink;
    fit(slide.subtitle, 600, place.height * 0.76, room);
    pen.fillText(slide.subtitle, middle, place.centre);
  }
  if (items.length) {
    const place = next(want.items);
    const row = place.height / rows;
    const column = room / columns;
    const box = row * 0.56;
    // One size for all lines, so the list reads as a list.
    const size = Math.min(...items.map((item) => fit(item, 600, row * 0.62, column - box * 1.6 - (columns === 2 ? 14 : 0))));
    pen.font = `600 ${size}px ${FONT}`;
    const widest = Math.max(...items.map((item) => pen.measureText(item).width)) + box * 1.6;
    const left = columns === 1 ? middle - widest / 2 : EDGE;
    pen.textAlign = 'left';
    items.forEach((item, index) => {
      const x = left + Math.floor(index / rows) * column;
      const centre = place.top + row * ((index % rows) + 0.5);
      pen.strokeStyle = flag.accent;
      pen.lineWidth = Math.max(5, box * 0.17);
      pen.lineCap = 'round';
      pen.lineJoin = 'round';
      pen.beginPath();
      pen.moveTo(x + box * 0.12, centre + box * 0.02);
      pen.lineTo(x + box * 0.42, centre + box * 0.32);
      pen.lineTo(x + box * 0.98, centre - box * 0.36);
      pen.stroke();
      pen.fillStyle = flag.ink;
      pen.fillText(item, x + box * 1.6, centre + size * 0.04);
    });
    pen.textAlign = 'center';
  }
  if (numbers.length) {
    const place = next(want.numbers);
    const column = room / numbers.length;
    numbers.forEach((item, index) => {
      const x = EDGE + column * (index + 0.5);
      pen.fillStyle = flag.accent;
      fit(item.value, 800, place.height * 0.62, column - 20);
      pen.fillText(item.value, x, place.top + place.height * 0.34);
      pen.fillStyle = flag.ink;
      fit(item.label, 600, place.height * 0.24, column - 20);
      pen.fillText(item.label, x, place.top + place.height * 0.83);
      if (index) {
        pen.fillStyle = `${flag.ink}55`;
        pen.fillRect(EDGE + column * index - 1.5, place.top + place.height * 0.14, 3, place.height * 0.74);
      }
    });
  }
  if (has.footer) {
    const place = next(want.footer);
    pen.shadowBlur = 0;
    pen.fillStyle = flag.accent;
    pen.beginPath();
    const height = place.height * 0.94;
    pen.rect(EDGE, place.centre - height / 2, room, height);
    pen.fill();
    pen.fillStyle = flag.cloth;
    fit(slide.footer, 800, place.height * 0.54, room - 60);
    pen.fillText(slide.footer, middle, place.centre + 2);
  }
  return canvas;
};
