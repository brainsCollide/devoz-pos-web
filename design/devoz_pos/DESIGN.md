---
name: DevOz POS
colors:
  surface: '#f7f9fb'
  surface-dim: '#d8dadc'
  surface-bright: '#f7f9fb'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#f2f4f6'
  surface-container: '#eceef0'
  surface-container-high: '#e6e8ea'
  surface-container-highest: '#e0e3e5'
  on-surface: '#191c1e'
  on-surface-variant: '#424654'
  inverse-surface: '#2d3133'
  inverse-on-surface: '#eff1f3'
  outline: '#737686'
  outline-variant: '#c3c6d7'
  surface-tint: '#0055d4'
  primary: '#0040a5'
  on-primary: '#ffffff'
  primary-container: '#0156d6'
  on-primary-container: '#cfd9ff'
  inverse-primary: '#b2c5ff'
  secondary: '#4e45d5'
  on-secondary: '#ffffff'
  secondary-container: '#6860ef'
  on-secondary-container: '#fffbff'
  tertiary: '#832900'
  on-tertiary: '#ffffff'
  tertiary-container: '#ab3800'
  on-tertiary-container: '#ffd0c0'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#dae2ff'
  primary-fixed-dim: '#b2c5ff'
  on-primary-fixed: '#001848'
  on-primary-fixed-variant: '#003fa3'
  secondary-fixed: '#e3dfff'
  secondary-fixed-dim: '#c3c0ff'
  on-secondary-fixed: '#100069'
  on-secondary-fixed-variant: '#372abf'
  tertiary-fixed: '#ffdbcf'
  tertiary-fixed-dim: '#ffb59b'
  on-tertiary-fixed: '#380d00'
  on-tertiary-fixed-variant: '#812800'
  background: '#f7f9fb'
  on-background: '#191c1e'
  surface-variant: '#e0e3e5'
typography:
  headline-lg:
    fontFamily: Plus Jakarta Sans
    fontSize: 32px
    fontWeight: '700'
    lineHeight: 40px
    letterSpacing: -0.02em
  headline-lg-mobile:
    fontFamily: Plus Jakarta Sans
    fontSize: 24px
    fontWeight: '700'
    lineHeight: 32px
    letterSpacing: -0.01em
  headline-md:
    fontFamily: Plus Jakarta Sans
    fontSize: 24px
    fontWeight: '600'
    lineHeight: 32px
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
    fontSize: 12px
    fontWeight: '400'
    lineHeight: 16px
  label-md:
    fontFamily: Plus Jakarta Sans
    fontSize: 14px
    fontWeight: '500'
    lineHeight: 20px
  label-sm:
    fontFamily: Plus Jakarta Sans
    fontSize: 12px
    fontWeight: '500'
    lineHeight: 16px
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  gutter: 1.5rem
  margin: 2rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 1rem
  space-lg: 1.5rem
  space-xl: 2.5rem
---

## Brand & Style

DevOz POS is engineered for modern retail environments, boutique storefronts, and contemporary service counters. The brand personality is approachable, efficient, and forward-thinking. It bridges the gap between utilitarian enterprise software and delightful consumer-grade interactions.

This design system employs a **Glassmorphism** style. The UI relies on frosted glass effects, translucent layers, and vibrant background blurs set against soft mesh gradients. This creates a spatial hierarchy where interactive elements float above a dynamic, calming canvas. The visual tone is light, airy, and tactile, evoking clarity and ease during high-volume transactions.

## Colors

The color palette is built around a vibrant primary blue (`#0156d6`) designed for high-conversion actions, paired with a deep indigo secondary tone (`#4338ca`) for structural accents. The foundation rests on a soft mesh gradient background blending light pastel blues and indigos, creating depth without visual fatigue. Surfaces are rendered in semi-transparent white with high-transparency alpha values to allow the background mesh to breathe through every card and container.

## Typography

Plus Jakarta Sans provides the voice for this design system, balancing geometric precision with soft, welcoming curves. Typography scales dynamically from expansive desktop headings down to compact mobile viewports, maintaining high legibility across inventory tables, checkout totals, and receipt summaries. Font weights are intentionally constrained to regular (400), medium (500), and bold (700) to keep the translucent interface clean and uncluttered.

## Layout & Spacing

A fluid grid system organizes content across form factors, adapting seamlessly from widescreen checkout terminals to handheld tablets. The layout relies on generous outer margins and consistent 24px (1.5rem) gutters to allow the underlying mesh gradient to frame the UI components. Component padding utilizes a predictable scale (`space-xs` to `space-xl`) to maintain comfortable breathing room within translucent glass containers. On mobile viewports, margins collapse to 16px to maximize data density for transaction flows.

## Elevation & Depth

Depth is achieved primarily through **Glassmorphism** techniques rather than traditional drop shadows. Surfaces use a high-transparency white fill (e.g., `rgba(255, 255, 255, 0.65)`) paired with a robust backdrop blur (`blur(16px)`). 

To define boundaries against the pastel mesh background, cards and interactive containers feature subtle, low-opacity white borders (`rgba(255, 255, 255, 0.4)`) combined with ultra-soft, diffused ambient shadows tinted in primary blue (`0 8px 32px 0 rgba(1, 86, 214, 0.08)`). Higher elevation tiers increase surface opacity slightly while amplifying the backdrop blur to create a realistic stacked glass effect.

## Shapes

The shape language utilizes a **Rounded** profile (`rounded-2xl` equivalents), giving every interactive surface and container soft, friendly geometry. Standard UI elements feature 0.5rem base rounding, while prominent cards, modals, and container panels scale up to 1rem (`rounded-lg`) and 1.5rem (`rounded-2xl`). This generous curvature softens the utilitarian nature of a POS terminal, matching the welcoming, approachable personality of Plus Jakarta Sans.

## Components

### Buttons
Primary action buttons utilize the primary color (`#0156d6`) with a subtle inner glow and solid fill, while secondary and tertiary buttons adopt translucent frosted glass styles with white borders and dark text. Hover states subtly increase surface brightness and expand the ambient shadow.

### Chips & Badges
Compact pill-shaped containers used for category filters and status indicators. They feature high-transparency glass fills, 1px subtle borders, and `label-sm` typography.

### Input Fields
Text inputs and search bars for product lookups are rendered as sunken or translucent glass wells with soft inner shadows, clear focus rings in primary blue, and placeholder text in muted neutral tones.

### Cards
Product catalog items, receipt summaries, and payment modules sit on frosted glass cards (`rounded-2xl`). They feature backdrop blur, subtle semi-transparent white borders, and light padding to separate inventory grids cleanly.

### Checkboxes & Radio Buttons
Custom control states with rounded geometry. Unchecked states use translucent wells; checked states fill with the primary blue brand color and display a crisp white checkmark or indicator dot.

### Specialized POS Components
- **Product Grids:** Responsive masonry or card grids optimized for touch targets on checkout displays.
- **Keypad Interfaces:** Numeric touch pads with glassmorphic keys that provide tactile visual feedback on press.
- **Order Summaries:** Floating sidebar panels with high backdrop blur to ensure readability against dynamic background gradients.