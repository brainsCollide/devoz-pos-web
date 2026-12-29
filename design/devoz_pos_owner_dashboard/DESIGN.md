---
name: DevOz POS Owner Dashboard
colors:
  surface: '#f6f9ff'
  surface-dim: '#d4dbe3'
  surface-bright: '#f6f9ff'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#edf4fd'
  surface-container: '#e7eff7'
  surface-container-high: '#e2e9f2'
  surface-container-highest: '#dce3ec'
  on-surface: '#151c23'
  on-surface-variant: '#424654'
  inverse-surface: '#2a3138'
  inverse-on-surface: '#eaf1fa'
  outline: '#737686'
  outline-variant: '#c3c6d7'
  surface-tint: '#0055d4'
  primary: '#0040a5'
  on-primary: '#ffffff'
  primary-container: '#0156d6'
  on-primary-container: '#cfd9ff'
  inverse-primary: '#b2c5ff'
  secondary: '#0051d5'
  on-secondary: '#ffffff'
  secondary-container: '#316bf3'
  on-secondary-container: '#fefcff'
  tertiary: '#394767'
  on-tertiary: '#ffffff'
  tertiary-container: '#515f80'
  on-tertiary-container: '#ccdaff'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#dae2ff'
  primary-fixed-dim: '#b2c5ff'
  on-primary-fixed: '#001848'
  on-primary-fixed-variant: '#003fa3'
  secondary-fixed: '#dbe1ff'
  secondary-fixed-dim: '#b4c5ff'
  on-secondary-fixed: '#00174b'
  on-secondary-fixed-variant: '#003ea8'
  tertiary-fixed: '#d8e2ff'
  tertiary-fixed-dim: '#b8c6ec'
  on-tertiary-fixed: '#0b1b38'
  on-tertiary-fixed-variant: '#384666'
  background: '#f6f9ff'
  on-background: '#151c23'
  surface-variant: '#dce3ec'
typography:
  headline-lg:
    fontFamily: Plus Jakarta Sans
    fontSize: 28px
    fontWeight: '700'
    lineHeight: 36px
    letterSpacing: -0.02em
  headline-md:
    fontFamily: Plus Jakarta Sans
    fontSize: 22px
    fontWeight: '600'
    lineHeight: 28px
    letterSpacing: -0.01em
  headline-sm:
    fontFamily: Plus Jakarta Sans
    fontSize: 18px
    fontWeight: '600'
    lineHeight: 24px
  body-lg:
    fontFamily: Plus Jakarta Sans
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 24px
  body-md:
    fontFamily: Plus Jakarta Sans
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
  body-sm:
    fontFamily: Plus Jakarta Sans
    fontSize: 13px
    fontWeight: '400'
    lineHeight: 18px
  label-lg:
    fontFamily: Plus Jakarta Sans
    fontSize: 14px
    fontWeight: '600'
    lineHeight: 20px
  label-md:
    fontFamily: Plus Jakarta Sans
    fontSize: 12px
    fontWeight: '600'
    lineHeight: 16px
  label-sm:
    fontFamily: Plus Jakarta Sans
    fontSize: 11px
    fontWeight: '600'
    lineHeight: 14px
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  gutter: 24px
  margin: 24px
  space-xs: 4px
  space-sm: 8px
  space-md: 16px
  space-lg: 24px
  space-xl: 32px
---

## Brand & Style

This design system delivers a professional SaaS experience tailored for business owners managing point-of-sale operations. The aesthetic is clean, trustworthy, and efficient, drawing from a Corporate / Modern style paradigm. 

- **Brand Personality:** Reliable, precise, authoritative yet accessible.
- **Target Audience:** Business owners and administrators requiring high-density data visibility without cognitive overload.
- **Emotional Response:** Confidence, control, and absolute clarity.

## Colors

The color palette is built on deep authoritative blues and clean structural surfaces. 

- **Primary (`#0156D6`)**: Used for primary actions, active states, and key data highlights.
- **Navy (`#0B1B38`)**: Applied to high-contrast headers, primary text, and dark structural accents.
- **Bright (`#2563EB`)**: Used for interactive hover states and secondary emphasis.
- **Soft Blue (`#DBEAFE`)**: Reserved for subtle highlights, badges, and selected row states.
- **Canvas (`#EFF6FF`)**: The ambient background color for the application layout.
- **Surface (`#F8FAFC`)**: Clean white/off-white card and container backgrounds.
- **Line (`#E2E8F0`)**: Structural borders and dividers.
- **Mute (`#94A3B8`)**: Secondary labels, placeholder text, and inactive states.
- **Ink (`#1E293B`)**: Primary body copy.
- **Ink 2 (`#475569`)**: Secondary body copy and descriptive metadata.

## Typography

Using Plus Jakarta Sans exclusively, this system establishes hierarchy through precise weight and scale changes. Large metrics and dashboard titles use tighter letter-spacing to maintain a compact, executive feel suitable for Indonesian financial and operational data displays.

## Layout & Spacing

This design system uses a structured 12-column fluid grid system optimized for desktop back-office efficiency. 

- **Layout Structure**: Fixed-width white sidebar (260px) paired with a fluid main content canvas (`#EFF6FF`).
- **Spacing Rhythm**: Based on an 8px grid scale, ensuring consistent vertical and horizontal rhythm across complex data tables, metric cards, and form layouts.
- **Breakpoints**: Desktop-first design. Tablet and mobile views collapse the sidebar into a drawer and stack multi-column metric grids into single columns.

## Elevation & Depth

Visual hierarchy is conveyed using a combination of clean surface tiers and ambient shadows. 

- **Surface Tiers**: White surfaces (`#F8FAFC`) sit cleanly atop the light blue canvas (`#EFF6FF`).
- **Shadows**: Low-opacity, diffused shadows (`0px 4px 6px -1px rgba(11, 27, 56, 0.05), 0px 2px 4px -1px rgba(11, 27, 56, 0.03)`) are applied to cards, floating action headers, and dropdown menus to create subtle lift without visual clutter.
- **Outlines**: Structural elements use crisp, low-contrast borders (`#E2E8F0`) to cleanly delineate sections without relying on heavy lines.

## Shapes

The shape language employs a consistent, friendly, yet professional radius ranging between 10px and 14px for containers, cards, and input fields.

- **Standard Radius (`12px`)**: Applied to cards, input fields, and structural containers.
- **Button Radius (`10px`)**: Applied to standard buttons and interactive elements for a snappy, clickable feel.
- **Badge Radius (`6px` to `8px`)**: Applied to status tags and small UI indicators.

## Components

Consistency across the back-office portal is maintained through strict component guidelines:

- **Buttons**: Primary actions use the Brand color (`#0156D6`) with 10px rounding and clear label typography. Secondary actions use subtle ghost styles with `#E2E8F0` borders.
- **Chips & Badges**: Compact indicators using Soft Blue (`#DBEAFE`) backgrounds with Primary text for active states, or Mute styles for inactive items.
- **Lists**: Clean data tables featuring alternating row hints, generous padding (`space-md`), and pinned header rows for dense inventory and sales logs.
- **Checkboxes & Radio Buttons**: Designed with precise 4px border-radius adjustments, utilizing Primary color fills when selected.
- **Input Fields**: Styled with white backgrounds, 12px rounding, and `#E2E8F0` borders. Focus states elevate the border to Bright (`#2563EB`) with a subtle Soft Blue glow ring.
- **Cards**: Surface containers (`#F8FAFC`) with subtle shadows and 12px rounding, used to group metrics, charts, and configuration panels.
- **Additional Components**: Specialized data-grid filters, currency input wrappers (IDR formatting), and permission-tier access badges tailored for multi-location store owners.