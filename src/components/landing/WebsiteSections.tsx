import React from "react";
import type { CmsContent } from "@/lib/cms/content";
import { DEFAULT_SECTION_ORDER } from "@/lib/cms/defaults";
import { AcademyIntro } from "./AcademyIntro";
import { Courses } from "./Courses";
import { CustomSection } from "./CustomSection";
import { EnquirySection } from "./EnquirySection";
import { Faculty } from "./Faculty";
import { FaqPreview } from "./FaqPreview";
import { Features } from "./Features";
import { FinalCta } from "./FinalCta";
import { Hero } from "./Hero";
import { HowItWorks } from "./HowItWorks";
import { Pricing } from "./Pricing";
import { Reviews } from "./Reviews";
import { WhatWeTeach } from "./WhatWeTeach";

export function WebsiteSections({ content }: { content: CmsContent }) {
  const { site, hero, landing, media } = content;
  const order = landing.sectionOrder && landing.sectionOrder.length > 0 ? landing.sectionOrder : DEFAULT_SECTION_ORDER;
  const visibility = landing.sectionVisibility ?? {};
  const customMap = new Map((landing.customSections ?? []).map((c) => [`custom:${c.id}`, c]));

  const renderedKeys = new Set<string>();
  const nodes: React.ReactNode[] = [];

  for (const key of order) {
    if (renderedKeys.has(key)) continue;
    renderedKeys.add(key);
    if (visibility[key] === false) continue;

    if (key.startsWith("custom:")) {
      const block = customMap.get(key);
      if (block) nodes.push(<CustomSection key={key} block={block} />);
      continue;
    }

    switch (key) {
      case "hero":
        nodes.push(<Hero key={key} hero={hero} landing={landing} />);
        break;
      case "what-we-teach":
        nodes.push(<WhatWeTeach key={key} landing={landing} />);
        break;
      case "about":
        nodes.push(<AcademyIntro key={key} landing={landing} media={media} />);
        break;
      case "courses":
        nodes.push(<Courses key={key} landing={landing} media={media} />);
        break;
      case "method":
        nodes.push(<Features key={key} landing={landing} />);
        break;
      case "faculty":
        nodes.push(<Faculty key={key} landing={landing} />);
        break;
      case "mock-tests":
        nodes.push(<HowItWorks key={key} landing={landing} />);
        break;
      case "reviews":
        nodes.push(<Reviews key={key} landing={landing} site={site} />);
        break;
      case "enquiry":
        nodes.push(<EnquirySection key={key} siteSettings={site} landing={landing} />);
        break;
      case "faq-preview":
        nodes.push(<FaqPreview key={key} landing={landing} />);
        break;
      case "pricing":
        if (site.featureFlags.showPricing) nodes.push(<Pricing key={key} />);
        break;
      case "final-cta":
        nodes.push(<FinalCta key={key} landing={landing} />);
        break;
    }
  }

  for (const [customKey, block] of customMap.entries()) {
    if (!renderedKeys.has(customKey) && visibility[customKey] !== false) {
      nodes.push(<CustomSection key={customKey} block={block} />);
    }
  }

  return <>{nodes}</>;
}
