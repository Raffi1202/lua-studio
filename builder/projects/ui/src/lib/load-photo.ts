import { PHOTO_LIMIT, boxOf, cropBox, colorsOf, photoJobs, photoOf, photoSize, screenLayout, screenOf, type Photo, type Project, type RadioFile } from '@lua-builder/core'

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

/** Bilder für die Funke: so zugeschnitten, abgedunkelt und mit runden Ecken, wie die Vorschau sie zeigt. Die Funke legt sie nur noch hin. */
export async function radioPhotos(project: Project): Promise<readonly RadioFile[]> {
  const screen = screenOf(project), layout = screenLayout(screen, screen.size === 'compact' ? [784, 316] : [800, 480]), C = colorsOf(project)
  return Promise.all(photoJobs(project).map(async ({ file, tile }) => {
    const photo = photoOf(project, tile)!, box = boxOf(layout, tile), w = Math.max(1, Math.round(box.w - 6)), h = Math.max(1, Math.round(box.h - 6)), canvas = document.createElement('canvas'), g = canvas.getContext('2d')!
    const image = new Image(); image.src = photo.data; await image.decode()
    canvas.width = w; canvas.height = h; g.fillStyle = C.background; g.fillRect(0, 0, w, h); g.imageSmoothingQuality = 'high'
    const f = (tile.whole ? Math.min : Math.max)(w / image.naturalWidth, h / image.naturalHeight), iw = image.naturalWidth * f, ih = image.naturalHeight * f
    g.save(); g.beginPath(); g.roundRect(0, 0, w, h, 6); g.clip()
    if (tile.view !== 'photo') { g.fillStyle = C.tile; g.fillRect(0, 0, w, h) }
    const cut = tile.view === 'photo' && tile.crop && !tile.whole ? cropBox({ w: image.naturalWidth, h: image.naturalHeight }, w, h, tile.crop) : null
    if (cut) g.drawImage(image, cut.x, cut.y, cut.w, cut.h); else g.drawImage(image, (w - iw) / 2, (h - ih) / 2, iw, ih)
    if (tile.view !== 'photo' && !tile.clear) { g.globalAlpha = 0.75; g.fillStyle = C.tile; g.fillRect(0, 0, w, h) }
    g.restore()
    const blob = await new Promise<Blob>((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('PNG'))), 'image/png'))
    return { path: file, data: new Uint8Array(await blob.arrayBuffer()) }
  }))
}
