// Aliados: a template for local businesses that support Caribbean Guard.
// No ally is published yet, so the list is empty and the page shows the card
// layout with placeholder fields plus an empty state. Tier prices are not
// confirmed by the organisation and are deliberately not shown.
// Card fields follow the ally-tiers proposal (2026-12-16); only fields marked
// public there belong here. A sponsor never changes safety content.
import Image from "next/image";

export type Ally = {
  name: string;
  category: string;
  beach: string;
  tier: "amigo" | "aliado" | "destacado";
  blurb?: string;
  hours?: string;
  photo?: { url: string; alt: string };
  mapsUrl?: string;
  website?: string;
  whatsapp?: string;
};

// Filled by hand once Caribbean Guard approves each listing.
const allies: Ally[] = [];

const tiers = [
  { name: "Amigo", unlocks: ["Nombre, categoría, playa y enlaces en esta página.", "Adhesivo con código QR para tu local."] },
  { name: "Aliado", unlocks: ["Todo lo de Amigo.", "Foto, horario, WhatsApp y una descripción breve en español e inglés.", "Tu nombre en la lista anual de agradecimiento."] },
  { name: "Aliado Destacado", unlocks: ["Todo lo de Aliado.", "Una historia breve sobre tu negocio.", "Un lugar en la primera fila de esta página."] },
];

const ordered = (list: Ally[]) => [...list].sort((a, b) =>
  Number(b.tier === "destacado") - Number(a.tier === "destacado") || a.name.localeCompare(b.name, "es"));

function AllyCard({ ally, template = false }: { ally: Ally; template?: boolean }) {
  const Title = template ? "h4" : "h3";
  return <article className={`ally-card${template ? " ally-card-template" : ""}`}>
    <div className="ally-photo">
      {ally.photo
        ? <Image src={ally.photo.url} alt={ally.photo.alt} width={800} height={600} unoptimized />
        : <span className="ally-photo-empty">{template ? "Foto del negocio" : ""}</span>}
      <span className="ally-badge">Aliado</span>
    </div>
    <div className="ally-body">
      <Title>{ally.name}</Title>
      <p className="ally-meta">{ally.category} · {ally.beach}</p>
      {ally.hours && <p className="ally-meta">{ally.hours}</p>}
      {ally.blurb && <p>{ally.blurb}</p>}
      <div className="ally-links">
        {template
          ? <><span>Cómo llegar</span><span>Sitio web</span></>
          : <>
            {ally.mapsUrl && <a href={ally.mapsUrl} target="_blank" rel="noopener noreferrer">Cómo llegar</a>}
            {ally.website && <a href={ally.website} target="_blank" rel="noopener noreferrer">Sitio web</a>}
            {ally.whatsapp && <a href={`https://wa.me/${ally.whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>}
          </>}
      </div>
    </div>
  </article>;
}

const placeholder: Ally = {
  name: "Nombre del negocio",
  category: "Categoría",
  beach: "Playa",
  tier: "aliado",
  blurb: "Una descripción de hasta 140 caracteres, revisada por Caribbean Guard antes de publicarse.",
};

export default function AlliesSection() {
  return <section id="aliados" className="allies" aria-labelledby="aliados-title">
    <div className="allies-intro">
      <h2 id="aliados-title">Aliados</h2>
      <p>Negocios locales que apoyan a los guardavidas voluntarios de esta costa. Tu aporte no cambia las alertas de seguridad ni la posición de los puestos.</p>
    </div>
    <div className="ally-tiers">
      {tiers.map(tier => <article className="ally-tier" key={tier.name}>
        <h3>{tier.name}</h3>
        <ul>{tier.unlocks.map(line => <li key={line}>{line}</li>)}</ul>
      </article>)}
    </div>
    <p className="allies-note">Ningún aliado se presenta como recomendado. La lista se ordena de la A a la Z.</p>
    {allies.length
      ? <div className="ally-list">{ordered(allies).map(ally => <AllyCard ally={ally} key={ally.name} />)}</div>
      : <div className="allies-empty">
        <div className="allies-empty-copy">
          <h3>Todavía no hay aliados publicados.</h3>
          <p>Así se verá cada negocio cuando Caribbean Guard apruebe su ficha. Si quieres que el tuyo sea el primero, escríbenos.</p>
          <a className="button-primary" href="mailto:caribbeanguard.pv@gmail.com?subject=Alianza%20con%20Caribbean%20Guard">Contactar sobre una alianza</a>
        </div>
        <AllyCard ally={placeholder} template />
      </div>}
  </section>;
}
