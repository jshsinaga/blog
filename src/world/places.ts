// The first stop is one stride beyond the starting point, along negative Z.
export const spacing = 18;
export const arrivalRadius = 5;
export const places = [
  { id: 'about', name: 'About' },
  { id: 'projects', name: 'Projects' },
  { id: 'contact', name: 'Contact' },
  { id: 'blog', name: 'Blog' },
].map((place, i) => {
  const z = -(i + 1) * spacing;
  // Set the Projects sheet just behind the pads so both fit in its circle.
  return { ...place, z, cardZ: place.id === 'projects' ? z - 1.1 : z };
});

export const cardOffset = 12.8;
export function cardWidth(aspect: number) {
  // Leave room between the near previews for the two distant ones in portrait.
  return Math.min(10.6, 8 * aspect);
}

// Frame the two distant sheets inside the gap between the nearer ones.
export function cardX(index: number, aspect: number) {
  const side = index % 2 === 0 ? -1 : 1;
  const width = cardWidth(aspect);
  if (index >= 2) return side * width * (aspect <= 1 ? 0.75 : 0.58);
  // Keep Projects in view on the approach as well as from Start.
  const projectSpan = aspect <= 1 ? 16 : 19.6;
  const available = (index === 0 ? 12.4 : projectSpan) * aspect;
  const offset = Math.min(cardOffset, available - width * 0.45);
  return side * (index === projectIndex ? Math.max(4.5, offset) : offset);
}

export const projectIndex = places.findIndex((place) => place.id === 'projects');
export const projectZ = places[projectIndex].z;
export const padOffset = 2.15;

// At a junction, scroll to the card unless it is already open.
export function adjacentStop(z: number, direction: number, active: number) {
  if (active >= 0) return Math.min(places.length - 1, active + Math.sign(direction));
  const junction = places.findIndex((place) => Math.abs(z - place.z) < arrivalRadius);
  if (junction >= 0) return junction;
  const progress = Math.max(0, -z / spacing);
  const next = direction > 0 ? Math.max(1, Math.ceil(progress)) : Math.floor(progress);
  return Math.min(places.length - 1, next - 1);
}
