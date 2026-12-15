import { AdventureDetail } from "@/components/world/adventure-detail";
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <AdventureDetail id={id} />;
}
