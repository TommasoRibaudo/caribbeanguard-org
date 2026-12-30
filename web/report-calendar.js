/* When a report happened, in the words the beach uses: month, part of the day,
   Semana Santa, year end, a national holiday or a weekend. Costa Rica is UTC-6
   all year, so local time is a fixed shift and never depends on the phone. */
(function (root) {
  "use strict";
  const OFFSET = -6 * 3600e3, DAY = 864e5;
  const local = at => new Date(new Date(at).getTime() + OFFSET);
  const iso = d => d.toISOString().slice(0, 10);
  function easter(y) { // Gregorian computus (Meeus)
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
    const g = Math.floor((8 * b + 13) / 25), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    const n = h + l - 7 * m + 114;
    return Date.UTC(y, Math.floor(n / 31) - 1, (n % 31) + 1);
  }
  const FIXED = ["01-01", "04-11", "05-01", "07-25", "08-02", "08-15", "08-31", "09-15", "12-01", "12-25"];
  /* One label per report, most specific first. */
  function season(at) {
    const d = local(at), day = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
    const md = iso(d).slice(5), e = easter(d.getUTCFullYear());
    if (day >= e - 7 * DAY && day <= e) return "semana_santa";
    if (md >= "12-24" || md <= "01-02") return "year_end";
    if (FIXED.includes(md)) return "holiday";
    return [0, 6].includes(d.getUTCDay()) ? "weekend" : "weekday";
  }
  const seasons = [
    { key: "semana_santa", es: "Semana Santa", en: "Holy Week" },
    { key: "year_end", es: "Fin de año", en: "Year end" },
    { key: "holiday", es: "Feriado", en: "Public holiday" },
    { key: "weekend", es: "Fin de semana", en: "Weekend" },
    { key: "weekday", es: "Entre semana", en: "Weekday" }
  ];
  const hours = [
    { key: "h06", from: 0, to: 9, es: "Antes de 9:00", en: "Before 9:00" },
    { key: "h09", from: 9, to: 12, es: "9:00 a 12:00", en: "9:00 to 12:00" },
    { key: "h12", from: 12, to: 15, es: "12:00 a 15:00", en: "12:00 to 15:00" },
    { key: "h15", from: 15, to: 18, es: "15:00 a 18:00", en: "15:00 to 18:00" },
    { key: "h18", from: 18, to: 24, es: "Después de 18:00", en: "After 18:00" }
  ];
  const weekdays = [["1", "Lunes", "Monday"], ["2", "Martes", "Tuesday"], ["3", "Miércoles", "Wednesday"], ["4", "Jueves", "Thursday"], ["5", "Viernes", "Friday"], ["6", "Sábado", "Saturday"], ["0", "Domingo", "Sunday"]].map(([key, es, en]) => ({ key, es, en }));
  const weekday = at => String(local(at).getUTCDay()), clock = at => local(at).getUTCHours(), day = at => iso(local(at));
  /* The first and last day a record can mean: one day, or a whole month. */
  const span = (at, precision) => { const d = local(at); return precision === "month" ? [iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1))), iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)))] : [iso(d), iso(d)]; };
  const addDays = (s, n) => iso(new Date(Date.parse(s + "T00:00:00Z") + n * DAY));
  const holyWeek = y => { const e = iso(new Date(easter(y))); return [addDays(e, -7), e]; };
  const month = at => iso(local(at)).slice(0, 7);
  const hour = at => { const h = local(at).getUTCHours(); return hours.find(x => h >= x.from && h < x.to).key; };
  /* "2026-12-29T15:24", for a datetime field, and back to a full timestamp. */
  const toField = at => local(at).toISOString().slice(0, 16);
  const fromField = s => s.length === 10 ? s + "T12:00:00-06:00" : s.slice(0, 16) + ":00-06:00";
  root.CGCalendar = Object.freeze({ season, seasons, month, hour, hours, weekday, weekdays, clock, day, span, addDays, holyWeek, toField, fromField, easter: y => iso(new Date(easter(y))) });
})(typeof window === "undefined" ? globalThis : window);
