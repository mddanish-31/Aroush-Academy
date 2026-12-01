"use client";

import React from "react";
import type { ProcessStep } from "@/content/types";
import type { CmsContent } from "@/lib/cms/content";
import { DEFAULT_SECTION_HEADERS } from "@/lib/cms/defaults";
import {
  arrayMove,
  CmsAddButton,
  CmsCard,
  CmsField,
  CmsOrderButtons,
  CmsSectionHeaderFields,
  cmsInputStyle,
  cmsSubCardStyle,
  updateAt,
} from "../CmsPrimitives";

const FEATURE_ICONS = [
  "BookOpen",
  "Users",
  "Compass",
  "CheckCircle2",
  "HelpCircle",
  "ClipboardCheck",
];

export function CmsMethodologyFeaturesEditor({
  mode,
  draft,
  onUpdateDraft,
}: {
  mode: "methodology" | "why-choose";
  draft: CmsContent;
  onUpdateDraft: (next: CmsContent) => void;
}) {
  const headers = draft.landing.sectionHeaders ?? DEFAULT_SECTION_HEADERS;

  function setLanding(patch: Partial<CmsContent["landing"]>) {
    onUpdateDraft({ ...draft, landing: { ...draft.landing, ...patch } });
  }

  function setHeaders(patch: Partial<typeof headers>) {
    setLanding({ sectionHeaders: { ...headers, ...patch } });
  }

  if (mode === "methodology") {
    const steps = draft.landing.timeline;
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
        <CmsCard
          title="Teaching Methodology - Learning Journey Header"
          subtitle="Edit heading and narrative above the 4-stage induction progression."
        >
          <CmsSectionHeaderFields
            eyebrow={headers.mockTests.eyebrow}
            heading={headers.mockTests.heading}
            subtitle={headers.mockTests.subtitle ?? DEFAULT_SECTION_HEADERS.mockTests.subtitle}
            onChange={(patch) => setHeaders({ mockTests: { ...headers.mockTests, ...patch } })}
          />
        </CmsCard>

        <CmsCard
          title="Learning Journey Stages"
          subtitle="Manage numbered progression cards displayed across the horizontal academic stepper."
          action={
            <CmsAddButton
              label="Add Stage"
              onClick={() => {
                const nextStep: ProcessStep = {
                  number: String(steps.length + 1).padStart(2, "0"),
                  title: "New Stage",
                  description: "Describe the milestone in student progression.",
                  durationLabel: `Stage ${steps.length + 1}`,
                  visible: true,
                };
                setLanding({ timeline: [...steps, nextStep] });
              }}
            />
          }
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
            {steps.map((step, idx) => (
              <div key={`${step.number}-${idx}`} style={cmsSubCardStyle}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: "8px",
                  }}
                >
                  <strong style={{ fontSize: "14px", color: "var(--brand-ink)" }}>
                    Stage {step.number}: {step.title}
                  </strong>
                  <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                    <label
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "6px",
                        fontSize: "12px",
                        fontWeight: 600,
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={step.visible !== false}
                        onChange={(e) =>
                          setLanding({
                            timeline: updateAt(steps, idx, { visible: e.target.checked }),
                          })
                        }
                      />
                      Visible
                    </label>
                    <CmsOrderButtons
                      index={idx}
                      total={steps.length}
                      canRemove={steps.length > 1}
                      onMoveUp={() => setLanding({ timeline: arrayMove(steps, idx, idx - 1) })}
                      onMoveDown={() => setLanding({ timeline: arrayMove(steps, idx, idx + 1) })}
                      onRemove={() => setLanding({ timeline: steps.filter((_, i) => i !== idx) })}
                    />
                  </div>
                </div>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 150px), 1fr))",
                    gap: "var(--space-3)",
                  }}
                >
                  <CmsField label="Step #">
                    <input
                      value={step.number}
                      onChange={(e) =>
                        setLanding({ timeline: updateAt(steps, idx, { number: e.target.value }) })
                      }
                      style={cmsInputStyle}
                    />
                  </CmsField>
                  <CmsField label="Stage Tag">
                    <input
                      value={step.durationLabel ?? `Stage ${idx + 1}`}
                      onChange={(e) =>
                        setLanding({
                          timeline: updateAt(steps, idx, { durationLabel: e.target.value }),
                        })
                      }
                      style={cmsInputStyle}
                    />
                  </CmsField>
                  <CmsField label="Stage Title">
                    <input
                      value={step.title}
                      onChange={(e) =>
                        setLanding({ timeline: updateAt(steps, idx, { title: e.target.value }) })
                      }
                      style={cmsInputStyle}
                    />
                  </CmsField>
                </div>

                <CmsField label="Stage Description">
                  <textarea
                    rows={2}
                    value={step.description}
                    onChange={(e) =>
                      setLanding({
                        timeline: updateAt(steps, idx, { description: e.target.value }),
                      })
                    }
                    style={cmsInputStyle}
                  />
                </CmsField>
              </div>
            ))}
          </div>
        </CmsCard>
      </div>
    );
  }

  const features = draft.landing.features;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
      <CmsCard
        title="Why Choose Us - Section Header"
        subtitle="Edit the heading and framing copy for academy differentiators."
      >
        <CmsSectionHeaderFields
          eyebrow={headers.method.eyebrow}
          heading={headers.method.heading}
          subtitle={headers.method.subtitle ?? DEFAULT_SECTION_HEADERS.method.subtitle}
          onChange={(patch) => setHeaders({ method: { ...headers.method, ...patch } })}
        />
      </CmsCard>

      <CmsCard
        title="Feature Cards"
        subtitle="Manage structured highlights explaining why students and parents choose ArousH Academy."
        action={
          <CmsAddButton
            label="Add Feature"
            onClick={() =>
              setLanding({
                features: [
                  ...features,
                  {
                    id: `feat-${Date.now()}`,
                    title: "New Academic Feature",
                    description: "Describe this structured academic advantage.",
                    icon: "BookOpen",
                    visible: true,
                  },
                ],
              })
            }
          />
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
          {features.map((feat, idx) => (
            <div key={feat.id} style={cmsSubCardStyle}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: "8px",
                }}
              >
                <strong style={{ fontSize: "14px", color: "var(--brand-ink)" }}>{feat.title}</strong>
                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <label
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "6px",
                      fontSize: "12px",
                      fontWeight: 600,
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={feat.visible !== false}
                      onChange={(e) =>
                        setLanding({
                          features: updateAt(features, idx, { visible: e.target.checked }),
                        })
                      }
                    />
                    Visible
                  </label>
                  <CmsOrderButtons
                    index={idx}
                    total={features.length}
                    canRemove={features.length > 1}
                    onMoveUp={() => setLanding({ features: arrayMove(features, idx, idx - 1) })}
                    onMoveDown={() => setLanding({ features: arrayMove(features, idx, idx + 1) })}
                    onRemove={() => setLanding({ features: features.filter((_, i) => i !== idx) })}
                  />
                </div>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 180px), 1fr))",
                  gap: "var(--space-3)",
                }}
              >
                <CmsField label="Title">
                  <input
                    value={feat.title}
                    onChange={(e) =>
                      setLanding({ features: updateAt(features, idx, { title: e.target.value }) })
                    }
                    style={cmsInputStyle}
                  />
                </CmsField>
                <CmsField label="Icon">
                  <select
                    value={feat.icon}
                    onChange={(e) =>
                      setLanding({ features: updateAt(features, idx, { icon: e.target.value }) })
                    }
                    style={cmsInputStyle}
                  >
                    {FEATURE_ICONS.map((ic) => (
                      <option key={ic} value={ic}>
                        {ic}
                      </option>
                    ))}
                  </select>
                </CmsField>
              </div>

              <CmsField label="Description">
                <textarea
                  rows={2}
                  value={feat.description}
                  onChange={(e) =>
                    setLanding({
                      features: updateAt(features, idx, { description: e.target.value }),
                    })
                  }
                  style={cmsInputStyle}
                />
              </CmsField>
            </div>
          ))}
        </div>
      </CmsCard>
    </div>
  );
}
