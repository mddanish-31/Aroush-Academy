"use client";

import React, { useEffect, useState } from "react";
import type { CmsContent } from "@/lib/cms/content";
import { readDemoPublishedCms } from "@/lib/cms/demoClient";
import { WebsiteSections } from "./WebsiteSections";

export function DemoHomeRenderer({ initialCms }: { initialCms: CmsContent }) {
  const [cms, setCms] = useState<CmsContent>(initialCms);

  useEffect(() => {
    const sync = () => {
      const saved = readDemoPublishedCms();
      if (saved) setCms(saved);
    };
    sync();
    window.addEventListener("aroush-cms-updated", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("aroush-cms-updated", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  return <WebsiteSections content={cms} />;
}
