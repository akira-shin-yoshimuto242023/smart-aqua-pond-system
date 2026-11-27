"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AppShell from "./AppShell";

export default function ProtectedPage({ children }) {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!localStorage.getItem("smart_aqua_token")) {
      router.replace("/login");
    } else {
      setReady(true);
    }
  }, [router]);

  if (!ready) return <div className="p-10 text-sm text-slate-500">Checking session...</div>;
  return <AppShell>{children}</AppShell>;
}
