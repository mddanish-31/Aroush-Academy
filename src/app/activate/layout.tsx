import React from "react";
import type { Metadata } from "next";
import { PRIVATE_ROBOTS } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Activate Account",
  description: "Set up your ArousH Academy portal password using your institutional activation link.",
  robots: PRIVATE_ROBOTS,
};

export default function ActivateLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
