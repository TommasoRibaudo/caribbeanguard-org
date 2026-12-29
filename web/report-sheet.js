/* A small Excel file, made on the device. Text is stored as text: a comment that
   starts with "=" cannot run as a formula, and no regional setting splits it.
   Cells: text, a number, { day: "2026-03-02" } or { hour: "14:30" }. */
(function (root) {
  "use strict";
  const enc = new TextEncoder(), HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', NS = "http://schemas.openxmlformats.org/", MAIN = NS + "spreadsheetml/2006/main", REL = NS + "officeDocument/2006/relationships";
  const safe = s => String(s).toWellFormed().replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n; });
  const crc = bytes => { let c = -1; for (const b of bytes) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return ~c >>> 0; };
  const le = parts => { const v = new DataView(new ArrayBuffer(parts.reduce((a, [size]) => a + size, 0))); let at = 0; for (const [size, x] of parts) { size === 4 ? v.setUint32(at, x, true) : v.setUint16(at, x, true); at += size; } return new Uint8Array(v.buffer); };
  /* A zip with nothing compressed, which is all an Excel file needs to be. */
  function zip(files) {
    const body = [], index = []; let at = 0, size = 0;
    for (const [name, text] of files) {
      const n = enc.encode(name), data = enc.encode(text), same = [[2, 20], [2, 0x0800], [2, 0], [2, 0], [2, 0x21], [4, crc(data)], [4, data.length], [4, data.length], [2, n.length], [2, 0]];
      const head = le([[4, 0x04034b50], ...same]), entry = le([[4, 0x02014b50], [2, 20], ...same, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]]);
      body.push(head, n, data); index.push(entry, n); at += head.length + n.length + data.length; size += entry.length + n.length;
    }
    return [...body, ...index, le([[4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, size], [4, at], [2, 0]])];
  }
  function cell(x) {
    if (x == null || x === "") return "<c/>";
    if (typeof x === "number") return `<c><v>${x}</v></c>`;
    if (x.day) return `<c s="1"><v>${Date.parse(x.day) / 864e5 + 25569}</v></c>`;
    if (x.hour) { const [h, m] = x.hour.split(":"); return `<c s="2"><v>${(+h * 60 + +m) / 1440}</v></c>`; }
    return `<c t="inlineStr"><is><t xml:space="preserve">${safe(x)}</t></is></c>`;
  }
  function xlsx(rows, name) {
    const last = String.fromCharCode(64 + rows[0].length) + rows.length; // up to 26 columns
    return new Blob(zip([
      ["[Content_Types].xml", `${HEAD}<Types xmlns="${NS}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`],
      ["_rels/.rels", `${HEAD}<Relationships xmlns="${NS}package/2006/relationships"><Relationship Id="r1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
      ["xl/workbook.xml", `${HEAD}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><sheets><sheet name="${safe(name)}" sheetId="1" r:id="r1"/></sheets></workbook>`],
      ["xl/_rels/workbook.xml.rels", `${HEAD}<Relationships xmlns="${NS}package/2006/relationships"><Relationship Id="r1" Type="${REL}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="r2" Type="${REL}/styles" Target="styles.xml"/></Relationships>`],
      ["xl/styles.xml", `${HEAD}<styleSheet xmlns="${MAIN}"><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf/><xf numFmtId="14" applyNumberFormat="1"/><xf numFmtId="20" applyNumberFormat="1"/></cellXfs></styleSheet>`],
      ["xl/worksheets/sheet1.xml", `${HEAD}<worksheet xmlns="${MAIN}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="${rows[0].length}" width="18" customWidth="1"/></cols><sheetData>${rows.map(r => `<row>${r.map(cell).join("")}</row>`).join("")}</sheetData><autoFilter ref="A1:${last}"/></worksheet>`]
    ]), { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  }
  root.CGSheet = { xlsx };
})(typeof window === "undefined" ? globalThis : window);
