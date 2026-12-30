// A copy of a picture at a given size: its middle, filling the shape. It uses nothing of the page, so it can run apart
// from it (components/small-picture-worker.ts).
export async function shrinkPicture(image: string, width: number, height: number) {
  const bytes = Uint8Array.from(atob(image.slice(image.indexOf(',') + 1)), (c) => c.charCodeAt(0)),
    whole = await createImageBitmap(new Blob([bytes])),
    scale = Math.max(width / whole.width, height / whole.height),
    w = width / scale,
    h = height / scale,
    canvas = new OffscreenCanvas(width, height),
    pen = canvas.getContext('2d')!;
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(whole, (whole.width - w) / 2, (whole.height - h) / 2, w, h, 0, 0, width, height);
  whole.close();
  const small = await canvas.convertToBlob({ type: 'image/webp', quality: 0.85 });
  return new Promise<string>((done, fail) => {
    const reader = new FileReader();
    reader.onload = () => done(reader.result as string);
    reader.onerror = () => fail(reader.error);
    reader.readAsDataURL(small);
  });
}
