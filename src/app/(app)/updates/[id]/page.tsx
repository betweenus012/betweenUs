import { UpdateDetail } from "@/components/updates/feed";
export default async function UpdatePage(props: PageProps<"/updates/[id]">) {
  const { id } = await props.params;
  return <UpdateDetail id={id} />;
}
