import type { Metadata } from "next";

import { InstallContent } from "@/components/InstallContent";
import { selfServeOpen } from "@/lib/admission";

export const metadata: Metadata = {
  title: "Add Locus to your editor · Locus",
  description:
    "One-click installs for Claude, Cursor and VS Code. Locus runs on your computer and reads only the project you have open.",
};

export default function InstallPage() {
  return <InstallContent selfServeOpen={selfServeOpen()} />;
}
