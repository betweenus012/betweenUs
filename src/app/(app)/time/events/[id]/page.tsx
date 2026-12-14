import { EventDetail } from "@/components/time/plans";
export default async function Page(props: PageProps<"/time/events/[id]">) {
  const { id } = await props.params;
  return <EventDetail id={id} />;
}
