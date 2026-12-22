# Cómo publicar un reporte de guardavidas ("Hoy en la playa")

For Caribbean Guard. A report is what a lifeguard saw on the beach today. It sits under the danger level on that beach's card, above the model data, with the guard's name and time. It lasts **12 hours**. After that the card goes back to "Sin reporte de guardavidas hoy" by itself and says the last report is too old.

## 1. Find the beach

Open `web/index.html` and look for `const ZONES = [`. Each beach has a line `today:null,`.

| Beach | id |
|---|---|
| Playa Negra | `cg:zone/playa-negra` |
| Puerto Viejo | `cg:zone/salsa-brava` |
| Playa Cocles | `cg:zone/cocles` |
| Playa Chiquita | `cg:zone/chiquita` |
| Punta Uva | `cg:zone/punta-uva` |

Playa Grande and Manzanillo cannot take a report yet. They have no local assessment.

## 2. Replace `today:null` with the report

```js
today:{
  notice:"care",                      // "no-swim", "care" or "normal"
  by:"Nombre Apellido",               // who saw it
  org:"Caribbean Guard",
  at:"2026-12-16T08:30:00-06:00",     // when, Costa Rica time (-06:00)
  flag:"yellow",                      // optional: "red", "yellow", "green" or "purple"
  note:{es:"Corriente fuerte en el canal este.", en:"Strong current in the east channel."}  // optional
},
```

What each notice says on the card:

| notice | Español | English |
|---|---|---|
| `no-swim` | Hoy no entres al agua | Stay out of the water today |
| `care` | Hoy hay que tener más cuidado de lo normal | More care than usual today |
| `normal` | Hoy sin novedad (plus "Sin novedad no quiere decir seguro.") | Nothing unusual today |

The flag gets its own line ("Bandera en la playa: amarilla"). It is never mixed into a number.

## 3. Publish

Raise the asset version (`?v=` in `index.html` and `sw.js`) so phones fetch the new page, then deploy as usual (`docs/deploy.md`).

## The card ignores a report when

- the time is in the future, or not a valid date,
- `by` or `org` is empty,
- `notice` is not one of the three words,
- it is 12 hours old or more.

An unknown `flag` value is left off the card. Check the card on a phone after publishing.
