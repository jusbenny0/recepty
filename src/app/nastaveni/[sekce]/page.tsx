import { Nastaveni, nadpis } from "../Nastaveni";

type Props = { params: Promise<{ sekce: string }> };
export async function generateMetadata({ params }: Props) {
  return { title: `${nadpis((await params).sekce)} | Nastavení` };
}

export default async function Page({ params }: Props) {
  return <Nastaveni cesta={(await params).sekce} />;
}
