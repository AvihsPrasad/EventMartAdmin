import { LoadingState } from "@/components/Brand";

/** Full-screen fallback for pages outside the admin shell (sign-in, account setup). */
export default function Loading() {
  return (
    <main className="flex min-h-screen items-center justify-center">
      <LoadingState />
    </main>
  );
}
