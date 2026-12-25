# Joshua's Blog

Interactive portfolio and blog built with Astro, Three.js, Tailwind CSS, and Astro Content Collections.

## Explore

Move the Jo keycap with WASD, the arrow keys, or the touch joystick. Drag to look around and press Space to jump. Scroll, swipe up or down, or use Page Down and Page Up to move between floating cards. The route runs from Start through About, Projects, Contact, and Blog. Small cards stay anchored in the world. Walk close to open one and away to collapse it. At Projects, step on a floor arrow or use the card buttons to change projects. Jump on a floor arrow to press it again. You can roam beyond the route in any direction. Press Escape or select Jo to return to the start. The blog opens in its reading layout.

Switch between the 3D world (`/?view=world`) and the original scrolling site (`/?view=classic`). The classic site opens by default, and the browser remembers the last choice in `portfolio-view`. Browsers without WebGL2 open the classic site. Reduced motion skips animated travel and ambient movement.

## Commands

```bash
bun install
bun run dev
bun run check
bun test
bun run build
bun run preview
```

## Features

- Markdown blog posts
- Content collections
- Blog archive with search, category filter, and pagination
- Blog detail pages with table of contents
- RSS feed
- Sitemap and robots.txt
- Dark/light mode
- Smooth scrolling with Lenis, respecting reduced-motion preferences
- Responsive Tailwind design

## Notes

- OG image metadata uses post images for now.
