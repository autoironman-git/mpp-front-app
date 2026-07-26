import { Suspense } from "react";
import DetailScreen from "@/components/detail/DetailScreen";

export default async function AttractionPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return (
    <Suspense>
      <DetailScreen slug={slug} />
    </Suspense>
  );
}
