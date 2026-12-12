"use client";

import { useLinkStatus } from "next/link";
import { useFormStatus } from "react-dom";
import { LoaderCircle } from "lucide-react";

/** Spinner + label for buttons while an action or navigation is in progress. */
export function Busy({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center justify-center gap-2">
      <LoaderCircle size={15} className="animate-spin motion-reduce:animate-none" aria-hidden />
      {children}
    </span>
  );
}

/**
 * Put inside a <Link>: shows a small spinner from the moment the link is clicked until the new page renders.
 * Delayed 120 ms (CSS) so instant navigations don't flicker.
 */
export function LinkPending({ className = "" }: { className?: string }) {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return (
    <LoaderCircle
      size={14}
      role="status"
      aria-label="Loading"
      className={`link-pending animate-spin motion-reduce:animate-none ${className}`}
    />
  );
}

/** Put inside a <Form>: spinner while the form's navigation (e.g. a search) is pending. */
export function FormPending({ className = "" }: { className?: string }) {
  const { pending } = useFormStatus();
  if (!pending) return null;
  return <LoaderCircle size={15} role="status" aria-label="Searching" className={`animate-spin motion-reduce:animate-none ${className}`} />;
}
