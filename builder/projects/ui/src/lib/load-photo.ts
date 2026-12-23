import { photoSize, type Photo } from '@lua-builder/core'

/** Bilddatei lesen, richtig drehen und auf Displaygrösse verkleinern. Mit Durchsicht als PNG, sonst als JPEG. */
export async function loadPhoto(file: File): Promise<Omit<Photo, 'id'>> {
  const source = await createImageBitmap(file, { imageOrientation: 'from-image' })
  try {
    const [w, h] = photoSize(source.width, source.height), canvas = document.createElement('canvas')
    canvas.width = w; canvas.height = h
    const g = canvas.getContext('2d')!
    g.imageSmoothingQuality = 'high'; g.drawImage(source, 0, 0, w, h)
    const clear = file.type !== 'image/jpeg' && g.getImageData(0, 0, w, h).data.some((x, i) => i % 4 === 3 && x < 255)
    return { name: file.name.replace(/\.[^.]+$/, '').slice(0, 60) || 'Foto', w, h, data: clear ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.85) }
  } finally { source.close() }
}
