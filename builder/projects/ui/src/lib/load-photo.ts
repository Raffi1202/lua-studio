import { PHOTO_LIMIT, photoSize, type Photo } from '@lua-builder/core'

/** Bilddatei lesen, richtig drehen und auf Displaygrösse verkleinern. Mit Durchsicht als PNG, sonst als JPEG. */
export async function loadPhoto(file: File): Promise<Omit<Photo, 'id'>> {
  const source = await createImageBitmap(file, { imageOrientation: 'from-image' })
  try {
    let [w, h] = photoSize(source.width, source.height), data = ''
    const canvas = document.createElement('canvas'), g = canvas.getContext('2d', { willReadFrequently: true })!
    // Bilder mit Durchsicht werden als PNG gross: dann so lange verkleinern, bis die Grenze je Bild passt
    for (;;) {
      canvas.width = w; canvas.height = h
      g.imageSmoothingQuality = 'high'; g.drawImage(source, 0, 0, w, h)
      const clear = file.type !== 'image/jpeg' && g.getImageData(0, 0, w, h).data.some((x, i) => i % 4 === 3 && x < 255)
      data = clear ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.85)
      if (data.length <= PHOTO_LIMIT.one || w < 50 || h < 50) break
      w = Math.round(w * 0.8); h = Math.round(h * 0.8)
    }
    return { name: file.name.replace(/\.[^.]+$/, '').slice(0, 60) || 'Foto', w, h, data }
  } finally { source.close() }
}
