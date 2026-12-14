# CmsColorTokenGrid Component API

Defined in `src/components/cms/CmsPrimitives.tsx` and exported alongside `CmsCard`, `CmsField`, and `cmsInputStyle`.

## Exported Types

```ts
export interface CmsColorTokenField<K extends string = string> {
  key: K;
  label: string;
}

export interface CmsContrastCheck {
  label: string;
  ratio: number;
  min: number;
}
```

## Component Signature

```ts
export function CmsColorTokenGrid<T extends object>({
  fields,
  values,
  defaults,
  onPatch,
  contrastChecks,
  contrastTitle = "WCAG AA Readability Check",
  contrastSurfaceColor = "var(--brand-limestone-light)",
}: {
  fields: readonly CmsColorTokenField<Extract<keyof T, string>>[];
  values: T;
  defaults: T;
  onPatch: (patch: Partial<T>) => void;
  contrastChecks?: readonly CmsContrastCheck[];
  contrastTitle?: string;
  contrastSurfaceColor?: string;
})
```

## Props Reference

| Prop | Type | Default | Description |
|---|---|---|---|
| `fields` | `readonly CmsColorTokenField<Extract<keyof T, string>>[]` | Required | Ordered list of color token keys and human-readable labels to render. Generic constraint `<T extends object>` accepts TypeScript `interface` types such as `FooterDesignConfig` and `DesignTokensConfig` directly without requiring an index signature. |
| `values` | `T` | Required | Current color token values object read for swatch and hex input display. |
| `defaults` | `T` | Required | Default token values used as the native `<input type="color">` fallback value whenever the current hex string is invalid (`!isValidHexColor(hexValue)`). |
| `onPatch` | `(patch: Partial<T>) => void` | Required | Partial state update callback invoked with `{ [key]: e.target.value.toUpperCase() } as Partial<T>` on either color picker or text input change. |
| `contrastChecks` | `readonly CmsContrastCheck[]` | `undefined` | Optional computed WCAG contrast results. The contrast summary card is rendered only when `contrastChecks && contrastChecks.length > 0`. |
| `contrastTitle` | `string` | `"WCAG AA Readability Check"` | Heading displayed inside the contrast summary card (`<strong>` element). |
| `contrastSurfaceColor` | `string` | `"var(--brand-limestone-light)"` | Background CSS token or color applied to the contrast summary container (`FooterDesign` passes `"var(--brand-limestone-light)"`; `DesignTab` passes `"var(--color-surface)"`). |

## Consumer Usage

### Footer Design (`CmsFooterDesignPanel.tsx`)

```tsx
<CmsColorTokenGrid
  fields={FOOTER_COLOR_FIELDS}
  values={design}
  defaults={DEFAULT_FOOTER_DESIGN}
  onPatch={patchDesign}
  contrastChecks={contrastChecks}
  contrastTitle="Footer Contrast Readability Check (WCAG AA 4.5:1)"
  contrastSurfaceColor="var(--brand-limestone-light)"
/>
```

### Site Design (`CmsDesignTab.tsx`)

```tsx
<CmsColorTokenGrid
  fields={COLOR_FIELDS}
  values={design}
  defaults={DEFAULT_DESIGN_TOKENS}
  onPatch={setDesign}
  contrastChecks={contrastChecks}
  contrastTitle="WCAG AA Readability Check"
  contrastSurfaceColor="var(--color-surface)"
/>
```
