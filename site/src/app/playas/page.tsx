import type { CSSProperties } from "react";
import Link from "next/link";
import { beaches, beachFeatureId, beachHref } from "@/lib/directory";
import { baseLevel, readDanger, readMapCopy } from "@/lib/levels";

export const metadata = { title: "Playas y mapa" };

// Each beach card carries the map's Direction B level band: numeral, pattern
// edge and instruction, from web/danger.js. It is the standing base level
// only (one short line under the band); today's conditions are on the map. Nothing commercial sits on this page.
export default function BeachesPage() {
  const danger = readDanger();
  const mapCopy = readMapCopy();
  return <div className="page-width directory-page">
    <div className="page-heading">
      <h1>Tu próxima playa,<br/><span>un poco más cerca.</span></h1>
      <p>Elige una playa para consultar su guía y ubicación. El mapa incluye información pendiente de revisión; no confirma las condiciones de hoy.</p>
      <Link className="button-primary" href="/mapa">Abrir el mapa completo </Link>
    </div>
    <div className="beach-directory">{beaches.map(beach => {
      const base = baseLevel(danger, beachFeatureId(beach), mapCopy);
      return <article className="beach-card" key={beach.id} aria-labelledby={`playa-${beach.id}`}>
        <div className="beach-card-head">
          <h2 id={`playa-${beach.id}`}>{beach.name}</h2><small>{beach.area}{base?.prohibited && <> · <b>Prohibido nadar</b></>}</small>
        </div>
        {base && <div className={`lv l${base.treatment}${base.prohibited ? " is-prohibited" : ""}`} style={{ "--rating": base.color } as CSSProperties}>
          <div className="lv-band">
            <p className="lv-num"><span className="sr-only">Nivel de peligro </span><b>{base.level}</b><span>de 5</span></p>
            <div className="lv-ins"><p className="ins">{base.es}</p><p className="ins-en" lang="en">{base.en}</p></div>
          </div>
          <span className="lv-edge" aria-hidden="true" />
        </div>}
        <p className="lv-foot">
          {base && <span className="lv-prov">Nivel base</span>}
          <Link className="beach-today" href={beachHref(beach)}>Revisa el mapa para hoy<span className="sr-only">: {beach.name}</span></Link>
        </p>
      </article>;
    })}</div>
    <p className="information-note">La señalización y los guardavidas en la playa tienen prioridad sobre esta guía. Las posiciones provisionales no sirven para navegación ni despacho de rescates.</p>
  </div>;
}
