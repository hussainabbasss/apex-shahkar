import { LoginForm } from "@/components/auth-form";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  return <LoginForm notice={(await searchParams).denied ? "This account isn't on the Apex team." : undefined} />;
}
