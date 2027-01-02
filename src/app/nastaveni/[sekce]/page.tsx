import { Nastaveni, nadpis } from "../Nastaveni";

type Props = {
  params: Promise<{ sekce: string }>;
  searchParams: Promise<{ google?: string | string[]; error?: string | string[] }>;
};
export async function generateMetadata({ params }: Props) {
  return { title: `${nadpis((await params).sekce)} | Nastavení` };
}

export default async function Page({ params, searchParams }: Props) {
  const sp = await searchParams;
  return (
    <Nastaveni
      cesta={(await params).sekce}
      googleStatus={typeof sp.google === "string" ? sp.google : null}
      googleError={typeof sp.error === "string" ? sp.error : null}
    />
  );
}
