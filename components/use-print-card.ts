import { useState } from 'react';

// Prints the plan's table card alone. While the first value is true the page also holds the card in a .table-card-print
// block, which is all that prints (body.print-card in app/globals.css).
export function usePrintCard(): [boolean, () => void] {
  const [printing, setPrinting] = useState(false);
  function print() {
    setPrinting(true);
    requestAnimationFrame(() => {
      document.body.classList.add('print-card');
      const done = () => {
        document.body.classList.remove('print-card');
        setPrinting(false);
        window.removeEventListener('afterprint', done);
      };
      window.addEventListener('afterprint', done);
      window.print();
    });
  }
  return [printing, print];
}
