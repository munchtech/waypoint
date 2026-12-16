import { useEffect, useState } from 'react';
import { guideHeadings } from '../lib/plan-jump';

// The guide section on screen: the last heading in the upper half of the window. Where a jump left the heading it went to
// (`jumpedTo`) there too, that one counts, even with the next close below it. Near the end of the notes a jump can't bring
// its heading that high, so there it counts anywhere on screen.
export function useReadingSection(sections: readonly string[], jumpedTo = '') {
  const [reading, setReading] = useState('');
  useEffect(() => {
    let frame = 0;
    const read = () => {
      frame = 0;
      let at = '';
      const page = document.documentElement,
        atEnd = window.scrollY + window.innerHeight >= page.scrollHeight - 4;
      for (const h of guideHeadings()) {
        const title = h.textContent?.trim() || '',
          top = h.getBoundingClientRect().top,
          // Just below where a jump leaves a heading; the bar above it grows and shrinks with what it asks.
          landing = parseFloat(getComputedStyle(h).scrollMarginTop) + 25,
          high = top <= Math.max(landing, window.innerHeight / 2);
        if (!high && !(atEnd && top < window.innerHeight)) break;
        if (!sections.includes(title)) continue;
        if (title === jumpedTo && top > 0) {
          at = title;
          break;
        }
        if (high) at = title;
      }
      setReading(at);
    };
    const queue = () => {
      frame ||= requestAnimationFrame(read);
    };
    queue();
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', queue);
      window.removeEventListener('resize', queue);
    };
  }, [sections, jumpedTo]);
  return reading;
}
