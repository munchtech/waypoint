import { jumped } from './scroll-place';

// The session guide's headings on the desk (### renders as h5, ## as h4). The folded short plan repeats some of their words,
// so only the guide itself is searched.
export function guideHeadings() {
  return [...document.querySelectorAll<HTMLElement>('.plan-guide :is(h4, h5)')];
}
// Scrolls to a guide heading once the notes have rendered it: a jump from another screen has to wait for the page.
export function jumpToHeading(title: string, behavior: ScrollBehavior = 'smooth', tries = 60) {
  const heading = guideHeadings().find((h) => h.textContent?.trim() === title);
  if (heading) {
    jumped();
    heading.scrollIntoView({ block: 'start', behavior });
  } else if (tries > 0) setTimeout(() => jumpToHeading(title, behavior, tries - 1), 50);
}
// Starting a scene can make the bar above the notes ask about the last one, and grow over the heading just jumped to:
// puts that heading back under it. Once the DM has scrolled on from it, nothing moves.
export function holdHeading(title: string) {
  const heading = guideHeadings().find((h) => h.textContent?.trim() === title),
    off = () =>
      heading!.getBoundingClientRect().top - parseFloat(getComputedStyle(heading!).scrollMarginTop);
  if (!heading || Math.abs(off()) > 40) return;
  setTimeout(() => {
    if (Math.abs(off()) < 4) return;
    jumped();
    heading.scrollIntoView({ block: 'start' });
  }, 120);
}
