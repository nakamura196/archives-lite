// Pixel size of a JPEG or PNG, read from the file header without an image library.
// A port of static_iiif's image_size.rb. Returns [width, height], or null for other
// formats, broken files and buffers too short to reach the size (the caller may retry
// with more bytes: a JPEG's size can sit after a large EXIF block).

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
// SOF0..SOF15 carry the frame size; C4 (DHT), C8 (JPG) and CC (DAC) do not.
const isSof = (code) => code >= 0xc0 && code <= 0xcf && code !== 0xc4 && code !== 0xc8 && code !== 0xcc;
// Markers without a length field.
const isStandalone = (code) => code === 0x01 || (code >= 0xd0 && code <= 0xd8);

export function imageSize(buf) {
  if (buf.length < 24) return null;
  if (buf.subarray(0, 8).equals(PNG_SIGNATURE)) return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
  if (buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let i = 2;
  while (i < buf.length) {
    if (buf[i++] !== 0xff) continue;
    if (i >= buf.length) return null;
    const code = buf[i++];
    if (code === 0xff || isStandalone(code)) {
      if (code === 0xff) i--; // a fill byte: the next 0xFF may start the marker
      continue;
    }
    if (i + 2 > buf.length) return null;
    const length = buf.readUInt16BE(i);
    if (isSof(code)) {
      if (i + 7 > buf.length) return null;
      return [buf.readUInt16BE(i + 5), buf.readUInt16BE(i + 3)]; // height comes first in the file
    }
    i += length;
  }
  return null;
}
