import type { RadioSerial, SerialChannel } from '@lua-studio/core'

/* Funke im USB-Modus «Seriell» über Web Serial und WebHID. Erlaubt ist im Hauptprogramm nur genau dieses Gerät (main.cjs). */
interface Port { readonly readable: ReadableStream<Uint8Array> | null; readonly writable: WritableStream<Uint8Array> | null; open(o: { baudRate: number }): Promise<void>; close(): Promise<void>; getInfo(): { usbVendorId?: number; usbProductId?: number } }
interface Hid { readonly vendorId: number; readonly productId: number; readonly opened: boolean; open(): Promise<void>; close(): Promise<void>; sendReport(id: number, data: Uint8Array): Promise<void> }
const VENDOR = 1155, PRODUCT = 22352
/** Befehl an die Bedienschnittstelle der Funke: USB-Modus «Ethos Suite» */
const TO_DRIVE = Uint8Array.of(0x81, 0x69)
type Devices = Navigator & { readonly serial?: { getPorts(): Promise<Port[]> }; readonly hid?: { getDevices(): Promise<Hid[]> } }

export class WebSerial implements RadioSerial {
  private readonly nav = navigator as Devices
  /** Das Betriebssystem nennt eine Funke im Modus «Laufwerk» nicht mehr als seriellen Anschluss */
  private async port(): Promise<Port | null> { return (await this.nav.serial?.getPorts().catch(() => []))?.find((p) => { const i = p.getInfo(); return i.usbVendorId === VENDOR && i.usbProductId === PRODUCT }) ?? null }
  async present(): Promise<boolean> { return !!(await this.port()) }
  async open(): Promise<SerialChannel> {
    const port = await this.port(); if (!port) throw new Error('gone')
    try { await port.open({ baudRate: 115200 }) } catch { throw new Error('busy') } // ein anderes Programm hält den Anschluss
    const out = port.writable!.getWriter(), reader = port.readable!.getReader(); let ended = false
    let data: (b: Uint8Array) => void = () => undefined, end: () => void = () => undefined
    const finish = async () => { if (ended) return; ended = true; end(); await reader.cancel().catch(() => undefined); reader.releaseLock(); await out.abort().catch(() => undefined); out.releaseLock()  /* abort: close wartete auf eine Funke, die nichts mehr abnimmt */; await port.close().catch(() => undefined) }
    const listen = async () => { try { for (;;) { const r = await reader.read(); if (r.done) break; data(r.value) } } catch { /* Kabel weg */ } void finish() }
    return { write: (d) => out.write(d), listen: (d, e) => { data = d; end = e; void listen() }, close: () => void finish(), later: (ms, f) => { const t = setTimeout(f, ms); return () => clearTimeout(t) } }
  }
  async toDrive(): Promise<boolean> {
    const d = (await this.nav.hid?.getDevices().catch(() => []))?.find((x) => x.vendorId === VENDOR && x.productId === PRODUCT); if (!d) return false
    // Die Funke meldet sich beim Umschalten ab: Ein Fehler beim Schliessen heisst nicht, dass es nicht ging
    try { if (!d.opened) await d.open(); await d.sendReport(0, TO_DRIVE); return true } catch { return false } finally { await d.close().catch(() => undefined) }
  }
}
/** null: dieses Gerät kann es nicht, etwa die Seite in einem Browser ohne Web Serial */
export function webSerial(): RadioSerial | null { return (navigator as Devices).serial ? new WebSerial() : null }
