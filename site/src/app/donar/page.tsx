import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import Fold from "@/components/Fold";
import RichTextSection from "@/components/sections/RichTextSection";
import { donarContent } from "@/content/donar";
import { parseDonationCopy, type DonationGroup } from "@/lib/donation";

export const metadata: Metadata = {
  title: "Donar",
  description:
    "Dona a Caribbean Guard: transferencia bancaria, PayPal o Sinpe Móvil para apoyar la seguridad acuática en el Caribe Sur de Costa Rica.",
};

const isBank = (group: DonationGroup) => /^(Banco|Cuenta)\b/.test(group.label);

function Group({ group, heading }: { group: DonationGroup; heading: "h3" | "h4" }) {
  const Heading = heading;
  return <div className="donate-group">
    <Heading>{group.label}</Heading>
    {group.lines.map(line => <p key={line} className={/^\+?[\d][\d\s-]+$/.test(line) ? "donate-figure" : undefined}>{line}</p>)}
  </div>;
}

export default function DonarPage() {
  const { intro } = donarContent;
  const copy = parseDonationCopy(intro.html.join(""));
  if (!copy) return <RichTextSection theme="bright" html={intro.html} image={intro.image} buttons={[intro.button]} />;
  const bank = copy.groups.filter(isBank);
  const others = copy.groups.filter(group => !isBank(group));
  return <div className="page-width directory-page donate-page">
    <div className="donate-intro">
      <div className="page-heading">
        <h1>{copy.title}</h1>
        <Fold summary="Qué hace tu donación">{copy.intro.map(paragraph => <p key={paragraph}>{paragraph}</p>)}</Fold>
        <a className="button-primary" href={intro.button.link} target="_blank" rel="noopener noreferrer">{intro.button.text}</a>
      </div>
      <figure className="donate-photo">
        <Image src={intro.image.url} alt={intro.image.alt} width={800} height={600} priority unoptimized referrerPolicy="no-referrer" />
      </figure>
    </div>
    <section aria-labelledby="como-donar">
      <h2 id="como-donar" className="donate-heading">{copy.heading}</h2>
      <div className="donate-methods">
        {bank.length > 0 && <article className="donate-card donate-bank">
          <Group group={bank[0]} heading="h3" />
          {bank.slice(1).map(group => <Group key={group.label} group={group} heading="h4" />)}
        </article>}
        {others.map(group => <article className="donate-card" key={group.label}>
          <Group group={group} heading="h3" />
          {group.label === "Paypal" && <a className="button-primary" href={intro.button.link} target="_blank" rel="noopener noreferrer">{intro.button.text}</a>}
        </article>)}
      </div>
    </section>
    <p className="donate-business"><Link className="text-link" href="/alianzas#aliados">¿Tienes un negocio? Conoce cómo ser aliado</Link></p>
  </div>;
}
