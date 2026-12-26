# Design Spec

## Site-wide visual identity

- The portfolio defines the visual identity: restrained neutral surfaces, generous spacing, light display typography, subtle italic emphasis, and thin borders.
- Use the same portfolio navbar and light/dark system throughout the classic site, including articles, tags, projects, about, and 404 pages.
- Keep the footer simple and centered. Keep the header clean, sticky, and readable.
- Use Figtree for interface text and JetBrains Mono for code and appropriate small details, as configured in the shared layout and CSS.
- Keep animations subtle, provide visible keyboard focus, and respect `prefers-reduced-motion`.

## Global theme and navigation

`global.css` is the source of truth for shared color tokens; do not redefine these only inside `.portfolio-page`.

| Token | Light | Dark |
| --- | --- | --- |
| `--folio-paper` | `#f9f9f8` | `#151717` |
| `--folio-ink` | `#202222` | `#eef0ef` |
| `--folio-muted` | `#707675` | `#a4aaa8` |
| `--folio-line` | `#dedfdd` | `#353b38` |

Page and navbar backgrounds must agree across routes. Cards, search, tag/filter controls, and the article table of contents use the same neutral palette; raised surfaces may use its secondary tones.

The classic navbar contains **Jo**, Home, About, Projects, Blog, Contact, 3D, search, and the theme toggle. Show Let's Talk when space allows. Do not vary its appearance by route. Keep the navbar free of a bottom border. Mark the current route appropriately; Blog remains active on individual article routes. Homepage section links must work from other pages (`/#about`, `/#contact`).

Preserve the mobile menu and Escape-to-close behavior, search button ID `search-open`, and theme button ID `theme-toggle`. Theme selection uses the `dark` class on `<html>` and the saved `localStorage` preference. Default to the white/light theme when no selection is saved; never consult the system color scheme.

## Interactive homepage

- The classic site is the default. The opt-in 3D view uses the same Figtree typography and monochrome colors. Keep the white horizon and fine grid quiet. Grid nodes lie flat on the floor. They brighten quickly at random, hold for one to five seconds, and fade quickly. Follow the saved dark theme.
- Keep the rounded Jo keycap centered in third person. Support unrestricted movement across the grid with WASD, arrow keys, or a touch joystick. Drag to turn the camera.
- Stack the control guide at the lower left and align the stop navigation at the lower right. On touchscreens, center the joystick between Explore and Jump.
- Keep the path straight from Start to About, Projects, Contact, and Blog. Anchor compact previews beside the path with fixed orientations. Approaching a stop opens one readable section above the mascot. Walking away restores its preview. Support scrolling and swiping between stops. Display the original image colors. Projects shows one complete project at a time with previous and next controls. Keep the frame steady as the contents slide and fade in the selected direction. Switch instantly with reduced motion. Explain how to step on the matching floor buttons, which trigger once per press. Blog links to the reading layout. Provide a route indicator on desktop and an Explore menu on touchscreens for direct access.
- Keep the route clear. A single oversized Caps Lock block sits beyond Blog on the right. It swaps scale with Jo until the player leaves, and giant jumps send a ripple through the floor.
- A square opening four cells wide sits near the right edge of the Start view. Adjust its position for narrow screens. Show the lower grid with parallax, the same colors as the main floor and a thin outline around the opening. When at least half of Jo’s base is over the opening, tip him inward over the supporting edge. Keep gravity, momentum, steering and camera follow active. The upper floor should hide Jo until he clears it. Let him right himself before landing in a different gap between stops each time. Skip the drop with reduced motion.
- When switching views, cover the viewport with the current theme and show the Jo loading indicator. Fade it away once the first scene frame or classic hero is ready. Respect reduced motion.
- Keep sound effects specific to the 3D view. Use quiet key taps for movement and short tones for interactions. Start audio on a user gesture, provide a sound switch beside the theme button, and remember the setting.
- On entry to 3D, pulse the grid nodes outward from Jo and briefly blink the controls into place. Skip this sequence with reduced motion.
- Skip automatic travel animations and ambient movement under reduced motion. Keep a visible Classic site switch and a **3D** link back. Do not remember the view choice: `/` always opens the classic site. Use the original homepage when WebGL2 is unavailable.

## Classic portfolio homepage

- `src/pages/index.astro` composes `PortfolioHero.astro`, `PortfolioAbout.astro`, `ProjectGallery.astro`, recent blog posts, and `PortfolioContact.astro`.
- Keep the hero portrait in a simple rounded rectangular frame, relatively narrow on desktop (currently 31% width). Do not restore an organic cutout shape or a small secondary photo/icon.
- The large hero image alternates between the portrait and logo with a smooth horizontal wipe. Preserve the pause/resume control and show a static photo under reduced motion. Do not replace this with blinking, flashing, or vertical squashing.
- Keep the existing section headings and the hero's developer role. Do not reintroduce the 01–04 timeline, decorative quotes such as “always a work in progress,” or small section labels such as “03 Selected work.”
- Homepage projects use an aligned grid: three columns on desktop, two on tablet, and one on mobile. Use compact 16:9 thumbnails with `object-fit: cover`, filling the thumbnail area without distortion or padded image mats. Do not use staggered or masonry positioning.
- Project data comes from `src/data/projects.ts`; the homepage displays a subset, while `/projects` displays the full archive. Keep cards the same height throughout each gallery and align tech stacks and source links at the bottom. Use the primary text color for technology icons and labels. Preserve project and source-code links.
- Keep Contact in the same light/dark palette as the rest of the page, with restrained decoration.

## Blog archive and articles

### Archive (`/blogs`)

- Start with the original `Hero.astro`: **Joshua's Writings**, its `RunningText.astro` typing effect, and “Writing the journey of building, breaking, and learning in technology.”
- Immediately below the hero, retain All Posts, archive search, category filters, clear/reset, tag navigation, the empty state, and pagination.
- Sort published posts newest first.
- Keep archive search and filtering local to the post list. Navbar search is the separate Pagefind modal; preserve both.
- Keep a visible “Follow via RSS” link to `/rss.xml` alongside the All Posts heading.

### Article pages

Retain article content, featured images, tags, dates, table of contents, code-copy controls, image zoom, sharing, comments, and SEO. Article pages use the same navbar and theme as the portfolio.

After sharing and before comments, show up to three related published posts with matching tag slugs. Exclude the current article, prioritize shared tag count, then newest publication date. Omit the section when no topics match.

Keep the table-of-contents open button below the sticky navbar. The open panel sits above the navbar and remains usable on mobile.

## Visual verification

For visual changes, inspect desktop and mobile in a browser, in both light and dark mode. Check horizontal overflow and affected interactions. Save browser screenshots under `output/playwright/`.

For global layout or theme changes, check the homepage, blog archive, an article, projects, about, tag index, a tag detail page, and the 404 page. A homepage fix does not prove other routes are correct.
