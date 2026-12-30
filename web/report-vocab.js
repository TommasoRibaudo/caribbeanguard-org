/* The words a report can use. ONE LIST, read by the report form, the guard map,
   the server and the importer, so a new cause or a new kind of helper is one
   line here and no database migration.

   `also` holds other spellings found in old patrol reports. The importer
   compares without accents, case or punctuation, against the key, both labels
   and `also`. Never delete a key that has been used: set `retired:true`. */
(function (root) {
  "use strict";
  const v = (key, es, en, more) => Object.assign({ key, es, en }, more);
  const kinds = [
    v("prevention", "Prevención", "Prevention", {
      ask: { es: "Alguien avisó del peligro antes de que pasara algo.", en: "Someone warned of a danger before anything happened." },
      people: { es: "¿A cuántas personas avisaron?", en: "How many people were warned?" },
      why: { es: "¿Cuál era el peligro?", en: "What was the danger?" },
      also: ["prevenciones", "preventive action", "advertencia"] }),
    v("incident", "Incidente", "Incident", {
      ask: { es: "Alguien necesitó atención por una herida, un golpe o una picadura.", en: "Someone needed care for a cut, a fall or a sting." },
      people: { es: "¿Cuántas personas necesitaron ayuda?", en: "How many people needed help?" },
      why: { es: "¿Por qué necesitó ayuda?", en: "Why was help needed?" },
      also: ["incidentes", "atención médica", "medical aid", "intervención", "intervenciones"] }),
    v("rescue", "Rescate", "Rescue", {
      ask: { es: "Alguien ayudó a una persona en peligro a salir del agua.", en: "Someone helped a person in danger get out of the water." },
      people: { es: "¿Cuántas personas rescataron?", en: "How many people were rescued?" },
      why: { es: "¿Qué puso a la persona en peligro?", en: "What put the person in danger?" },
      also: ["rescates", "salvamento"] })
  ];
  // `for` lists the events that offer the cause. A guard can still file any.
  const water = ["prevention", "rescue"], care = ["incident"];
  const causes = [
    v("rip_current", "Corriente de resaca", "Rip current", { for: water, also: ["resaca", "corriente", "corriente de retorno"] }),
    v("waves", "Olas fuertes", "Strong waves", { for: water, also: ["oleaje", "olas"] }),
    v("reef", "Arrecife o rocas", "Reef or rocks", { for: water, also: ["arrecife", "rocas", "coral"] }),
    v("exhaustion", "Cansancio", "Exhaustion", { for: ["rescue"], also: ["agotamiento", "fatiga"] }),
    v("sting", "Picadura o mordida", "Sting or bite", { for: care, also: ["picadura", "mordida", "abeja", "medusa", "aguamala"] }),
    v("wound", "Corte o herida", "Cut or wound", { for: care, also: ["herida", "corte", "cortada"] }),
    v("injury", "Golpe o caída", "Hit or fall", { for: care, also: ["golpe", "caída", "luxación", "hombro dislocado"] }),
    v("heat", "Calor", "Heat", { for: care, also: ["insolación", "deshidratación", "golpe de calor"] }),
    v("other", "Otra cosa", "Something else", { for: ["prevention", "incident", "rescue"], also: ["otro", "otra"] }),
    v("unknown", "No sé", "Not sure", { for: ["prevention", "incident", "rescue"], also: ["desconocido", "n/a"] })
  ];
  // Anyone can tell a lifeguard from a bystander. Only guards know the patrol type.
  const helpers = [
    v("guard", "Guardavidas", "A lifeguard", { ask: "public", also: ["salvavidas"] }),
    v("patrol", "Patrulla", "Patrol", { ask: "guard", also: ["patrulla en turno", "on duty"] }),
    v("mobile", "Patrulla móvil", "Mobile patrol", { ask: "guard", also: ["móvil"] }),
    v("off_duty", "Guardavidas fuera de turno", "Off-duty lifeguard", { ask: "guard", also: ["patrulla fuera de turno", "fuera de turno", "off duty patrol"] }),
    v("passerby", "Otra persona", "Someone else", { ask: "both", also: ["transeúnte", "alguien que pasaba", "bañista", "turista", "surfista"] }),
    v("unknown", "No sé", "Not sure", { ask: "public", also: ["desconocido"] })
  ];
  const equipment = [
    v("yes", "Sí", "Yes", { also: ["si", "x", "1", "true"] }),
    v("no", "No", "No", { also: ["0", "false", "ninguno"] }),
    v("unknown", "No sé", "Not sure")
  ];
  const severity = [
    v("minor", "Leve", "Minor", { also: ["no grave", "non serious"] }),
    v("serious", "Grave", "Serious", { also: ["seria", "serio"] })
  ];
  // `at` is where a report with a beach and no station is drawn on the map.
  const beaches = [
    v("Playa Negra", "Playa Negra", "Playa Negra", { at: [9.65598, -82.76513] }),
    v("Salsa Brava", "Puerto Viejo", "Puerto Viejo", { at: [9.65895, -82.75438], also: ["salsa brava"] }),
    v("Cocles", "Cocles", "Cocles", { at: [9.65568, -82.73996], also: ["playa cocles"] }),
    v("Chiquita", "Playa Chiquita", "Playa Chiquita", { at: [9.64286, -82.71555], also: ["chiquita"] }),
    v("Punta Uva", "Punta Uva", "Punta Uva", { at: [9.63866, -82.69468] }),
    v("Playa Grande", "Playa Grande", "Playa Grande", { at: [9.63624, -82.67834] }),
    v("Manzanillo", "Manzanillo", "Manzanillo", { at: [9.63392, -82.65718] })
  ];
  const lists = { kind: kinds, cause: causes, helper: helpers, equipment, severity, beach: beaches };
  const fold = s => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const get = (list, key) => lists[list].find(x => x.key === key) || null;
  const label = (list, key, lang = "es") => { const x = get(list, key); return x ? x[lang] || x.es : String(key ?? ""); }; // an unknown word is shown, never hidden
  /* Free text to a key, or null. Never guesses: no partial matching. */
  function match(list, text) {
    const f = fold(text);
    if (!f) return null;
    const hit = lists[list].find(x => [x.key, x.es, x.en, ...(x.also || [])].some(w => fold(w) === f));
    return hit ? hit.key : null;
  }
  root.CGVocab = Object.freeze({ lists, get, label, match, fold });
})(typeof window === "undefined" ? globalThis : window);
