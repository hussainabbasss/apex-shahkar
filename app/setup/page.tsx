import type { Metadata } from "next";

import { SetupForm } from "@/components/auth-form";

export const metadata: Metadata = { referrer: "no-referrer" };

export default async function SetupPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  return <SetupForm token={(await searchParams).token ?? ""} />;
}
