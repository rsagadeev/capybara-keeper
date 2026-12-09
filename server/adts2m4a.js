'use strict';
/* v0.9.29: AAC в обёртке ADTS (так пишет нативный диктофон в приложении для iOS/Android) → контейнер M4A (MP4),
   который принимает OpenAI. Без ffmpeg: кадры ADTS переносятся как есть, строится минимальный moov (один звуковой трек). */
const SR = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];
function isAdts(buf) { return buf.length > 7 && buf[0] === 0xFF && (buf[1] & 0xF6) === 0xF0; }
function parseAdts(buf) {
  const frames = []; let i = 0, cfg = null;
  while (i + 7 <= buf.length) {
    if (buf[i] !== 0xFF || (buf[i + 1] & 0xF6) !== 0xF0) { i++; continue; }       // ищем синхрослово
    const prot = buf[i + 1] & 1, prof = (buf[i + 2] >> 6) + 1, sfi = (buf[i + 2] >> 2) & 15;
    const ch = ((buf[i + 2] & 1) << 2) | (buf[i + 3] >> 6);
    const len = ((buf[i + 3] & 3) << 11) | (buf[i + 4] << 3) | (buf[i + 5] >> 5);
    const blocks = (buf[i + 6] & 3) + 1, hl = prot ? 7 : 9;
    if (len < hl || i + len > buf.length || sfi > 12) break;
    if (!cfg) cfg = { prof, sfi, ch: ch || 1, rate: SR[sfi] };
    if (blocks === 1) frames.push(buf.subarray(i + hl, i + len));
    i += len;
  }
  return { cfg, frames };
}
const u32 = n => { const b = Buffer.alloc(4); b.writeUInt32BE(n >>> 0); return b; };
const u16 = n => { const b = Buffer.alloc(2); b.writeUInt16BE(n); return b; };
const box = (type, ...parts) => { const body = Buffer.concat(parts); return Buffer.concat([u32(body.length + 8), Buffer.from(type, 'latin1'), body]); };
const full = (type, ver, flags, ...parts) => box(type, Buffer.from([ver, (flags >> 16) & 255, (flags >> 8) & 255, flags & 255]), ...parts);
const desc = (tag, body) => { const n = body.length; return Buffer.concat([Buffer.from([tag, 0x80 | ((n >> 21) & 127), 0x80 | ((n >> 14) & 127), 0x80 | ((n >> 7) & 127), n & 127]), body]); };
function adtsToM4a(buf) {
  const { cfg, frames } = parseAdts(buf);
  if (!cfg || !frames.length) return null;
  const n = frames.length, dur = n * 1024, rate = cfg.rate;
  const asc = Buffer.from([(cfg.prof << 3) | (cfg.sfi >> 1), ((cfg.sfi & 1) << 7) | (cfg.ch << 3)]);
  const esds = full('esds', 0, 0, desc(3, Buffer.concat([u16(1), Buffer.from([0]),
    desc(4, Buffer.concat([Buffer.from([0x40, 0x15, 0, 0, 0]), u32(128000), u32(0), desc(5, asc)])), desc(6, Buffer.from([2]))])));
  const mp4a = box('mp4a', Buffer.alloc(6), u16(1), Buffer.alloc(8), u16(cfg.ch), u16(16), u16(0), u16(0), u32(rate * 65536), esds);
  const sizes = Buffer.concat(frames.map(f => u32(f.length)));
  const ftyp = box('ftyp', Buffer.from('M4A ', 'latin1'), u32(0), Buffer.from('M4A mp42isom', 'latin1'));
  const matrix = Buffer.concat([u32(0x10000), u32(0), u32(0), u32(0), u32(0x10000), u32(0), u32(0), u32(0), u32(0x40000000)]);
  const build = chunkOff => {
    const stbl = box('stbl', full('stsd', 0, 0, u32(1), mp4a), full('stts', 0, 0, u32(1), u32(n), u32(1024)),
      full('stsc', 0, 0, u32(1), u32(1), u32(n), u32(1)), full('stsz', 0, 0, u32(0), u32(n), sizes), full('stco', 0, 0, u32(1), u32(chunkOff)));
    const minf = box('minf', full('smhd', 0, 0, u32(0)), box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))), stbl);
    const mdia = box('mdia', full('mdhd', 0, 0, u32(0), u32(0), u32(rate), u32(dur), u16(0x55c4), u16(0)),
      full('hdlr', 0, 0, u32(0), Buffer.from('soun', 'latin1'), Buffer.alloc(12), Buffer.from('SoundHandler\0', 'latin1')), minf);
    const msDur = Math.round(dur * 1000 / rate);
    const tkhd = full('tkhd', 0, 3, u32(0), u32(0), u32(1), u32(0), u32(msDur), Buffer.alloc(8), u16(0), u16(0), u16(0x0100), u16(0), matrix, u32(0), u32(0));
    const mvhd = full('mvhd', 0, 0, u32(0), u32(0), u32(1000), u32(msDur), u32(0x10000), u16(0x0100), Buffer.alloc(10), matrix, Buffer.alloc(24), u32(2));
    return box('moov', mvhd, box('trak', tkhd, mdia));
  };
  const moov0 = build(0), off = ftyp.length + moov0.length + 8;
  const data = Buffer.concat(frames);
  return Buffer.concat([ftyp, build(off), u32(data.length + 8), Buffer.from('mdat', 'latin1'), data]);
}
module.exports = { isAdts, adtsToM4a, parseAdts };
