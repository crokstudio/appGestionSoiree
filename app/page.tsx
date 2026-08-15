import BandeApp from "./BandeApp";

export default async function HomePage({ searchParams }: { searchParams: Promise<{ demo?: string; join?: string }> }) {
  const params = await searchParams;
  return <BandeApp demoMode={params.demo === "1"} inviteToken={params.join || ""} />;
}
