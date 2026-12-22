// Heart rate from any Bluetooth chest strap or watch that broadcasts the standard
// Heart Rate service (Web Bluetooth: Chrome on Android, Mac, Windows; not iPhone Safari).
import { onPhone, tellPhone } from '../state/phone';

export function parseHeartRate(view: DataView): number {
  const flags = view.getUint8(0);
  return flags & 0x1 ? view.getUint16(1, true) : view.getUint8(1);
}

/** On iPhone the rate comes from Apple Watch through Health; the phone calls `heart` in session.ts with each beat rate. */
export const phoneHeart = async (): Promise<boolean> => await tellPhone('heart', { on: true }) === true;

interface BtChar extends EventTarget { value?: DataView; startNotifications(): Promise<unknown> }
interface BtDevice extends EventTarget { name?: string; gatt?: { connect(): Promise<{ getPrimaryService(s: string): Promise<{ getCharacteristic(c: string): Promise<BtChar> }>; disconnect(): void }> } }
interface Bt { requestDevice(o: unknown): Promise<BtDevice> }

export const heartRateSupported = (): boolean => onPhone || typeof navigator !== 'undefined' && 'bluetooth' in navigator;

export async function connectHeartRate(onBpm: (bpm: number) => void, onGone: () => void): Promise<{ name: string; stop: () => void } | null> {
  const bt = (navigator as unknown as { bluetooth?: Bt }).bluetooth;
  if (!bt) return null;
  try {
    const device = await bt.requestDevice({ filters: [{ services: ['heart_rate'] }] });
    const server = await device.gatt!.connect();
    const svc = await server.getPrimaryService('heart_rate');
    const ch = await svc.getCharacteristic('heart_rate_measurement');
    const onVal = () => { if (ch.value) onBpm(parseHeartRate(ch.value)); };
    ch.addEventListener('characteristicvaluechanged', onVal);
    device.addEventListener('gattserverdisconnected', onGone);
    await ch.startNotifications();
    return { name: device.name ?? 'Heart rate', stop: () => { ch.removeEventListener('characteristicvaluechanged', onVal); server.disconnect(); } };
  } catch {
    return null;
  }
}
