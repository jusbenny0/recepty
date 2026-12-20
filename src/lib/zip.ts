/**
 * Minimální zapisovač ZIP (D6, export dat) bez další závislosti: metoda „stored“ (bez komprese; WebP fotky jsou
 * už zkomprimované a JSON je malý), UTF-8 názvy, bez ZIP64 (jeden soubor i celý archiv pod 4 GB; kvóta účtu je 200 MB).
 * Proudově: v paměti je vždy jen jeden soubor, archiv se posílá po kouscích (ReadableStream).
 */

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function dosCas(d: Date): { time: number; date: number } {
  const year = Math.max(1980, d.getFullYear());
  return {
    time: (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2),
    date: ((year - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
  };
}

export interface ZipPolozka {
  /** cesta v archivu, např. "data.json" nebo "fotky/abc.webp" */
  name: string;
  data: Uint8Array;
}

const LIMIT = 0xffffffff;

/** Archiv ZIP z položek, které dodá (asynchronní) generátor. Chyba generátoru stream ukončí chybou. */
export function zipStream(polozky: AsyncIterable<ZipPolozka>, kdy: Date = new Date()): ReadableStream<Uint8Array> {
  const { time, date } = dosCas(kdy);
  const central: Buffer[] = [];
  let offset = 0;
  let pocet = 0;
  const iterator = polozky[Symbol.asyncIterator]();
  let hotovo = false;

  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      if (hotovo) return;
      const dalsi = await iterator.next();
      if (!dalsi.done) {
        const { name, data } = dalsi.value;
        const jmeno = Buffer.from(name, "utf8");
        const crc = crc32(data);
        if (data.length >= LIMIT || offset >= LIMIT) throw new Error("ZIP: archiv je příliš velký.");
        const local = Buffer.alloc(30);
        local.writeUInt32LE(0x04034b50, 0);
        local.writeUInt16LE(20, 4); // verze pro rozbalení
        local.writeUInt16LE(0x0800, 6); // bit 11: názvy v UTF-8
        local.writeUInt16LE(0, 8); // stored
        local.writeUInt16LE(time, 10);
        local.writeUInt16LE(date, 12);
        local.writeUInt32LE(crc, 14);
        local.writeUInt32LE(data.length, 18);
        local.writeUInt32LE(data.length, 22);
        local.writeUInt16LE(jmeno.length, 26);
        local.writeUInt16LE(0, 28);

        const cd = Buffer.alloc(46);
        cd.writeUInt32LE(0x02014b50, 0);
        cd.writeUInt16LE(0x0314, 4); // vytvořeno: Unix, verze 2.0
        cd.writeUInt16LE(20, 6);
        cd.writeUInt16LE(0x0800, 8);
        cd.writeUInt16LE(0, 10);
        cd.writeUInt16LE(time, 12);
        cd.writeUInt16LE(date, 14);
        cd.writeUInt32LE(crc, 16);
        cd.writeUInt32LE(data.length, 20);
        cd.writeUInt32LE(data.length, 24);
        cd.writeUInt16LE(jmeno.length, 28);
        cd.writeUInt16LE(0, 30); // extra
        cd.writeUInt16LE(0, 32); // komentář
        cd.writeUInt16LE(0, 34); // disk
        cd.writeUInt16LE(0, 36); // interní atributy
        cd.writeUInt32LE((0o100644 << 16) >>> 0, 38); // soubor rw-r--r--
        cd.writeUInt32LE(offset, 42);
        central.push(cd, jmeno);

        controller.enqueue(new Uint8Array(Buffer.concat([local, jmeno])));
        controller.enqueue(data);
        offset += local.length + jmeno.length + data.length;
        pocet++;
        return;
      }
      hotovo = true;
      const cdBuf = Buffer.concat(central);
      if (pocet > 0xffff || offset + cdBuf.length >= LIMIT) throw new Error("ZIP: archiv je příliš velký.");
      const end = Buffer.alloc(22);
      end.writeUInt32LE(0x06054b50, 0);
      end.writeUInt16LE(0, 4);
      end.writeUInt16LE(0, 6);
      end.writeUInt16LE(pocet, 8);
      end.writeUInt16LE(pocet, 10);
      end.writeUInt32LE(cdBuf.length, 12);
      end.writeUInt32LE(offset, 16);
      end.writeUInt16LE(0, 20);
      controller.enqueue(new Uint8Array(Buffer.concat([cdBuf, end])));
      controller.close();
    },
    async cancel() {
      await iterator.return?.();
    },
  });
}
