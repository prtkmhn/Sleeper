import { solo, wav } from './solo';

self.onmessage = ({ data: d }: MessageEvent) => {
  const file = wav(...solo(d.song, d.part, d.pitch, d.seconds, d.rate, d.bank), d.rate);
  self.postMessage(file, { transfer: [file] });
};
