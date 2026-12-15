// The first stop is one stride beyond the starting point, along negative Z.
export const spacing = 18;
export const arrivalRadius = 4.5;
export const places = [
  { id: 'about', name: 'About', caption: 'Background & skills' },
  { id: 'projects', name: 'Projects', caption: 'Selected work' },
  { id: 'contact', name: 'Contact', caption: 'Get in touch' },
  { id: 'blog', name: 'Blog', caption: 'Notes & articles' },
].map((place, i) => ({ ...place, z: -(i + 1) * spacing }));

export const projectIndex = places.findIndex((place) => place.id === 'projects');
export const projectZ = places[projectIndex].z;
export const padOffset = 2.15;

// Index -1 represents the starting point. A gesture between two stops
// should move to the next one in the requested direction.
export function adjacentStop(z: number, direction: number) {
  const progress = -z / spacing;
  const current = Math.round(progress);
  const near = Math.abs(progress - current) * spacing < arrivalRadius;
  const next = near
    ? current + Math.sign(direction)
    : direction > 0
      ? Math.ceil(progress)
      : Math.floor(progress);
  return Math.max(-1, Math.min(places.length - 1, next - 1));
}
