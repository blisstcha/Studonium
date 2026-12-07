export type HomeIconName = 'agenda' | 'focus' | 'clock' | 'tasks' | 'edit' | 'trash';
const paths: Record<HomeIconName, string> = {
  agenda: 'M8 2v4m8-4v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14H3V6a2 2 0 0 1 2-2Z',
  focus: 'M9 2h6m-3 4v2m7-2 2 2M12 6a8 8 0 1 0 0 16 8 8 0 0 0 0-16Zm0 4v4l3 2',
  clock: 'M12 7v5l3 2M21 12a9 9 0 1 0-18 0 9 9 0 0 0 18 0',
  tasks: 'M9 6h11M9 12h11M9 18h11M3 6l1 1 2-2m-3 7 1 1 2-2m-3 7 1 1 2-2',
  edit: 'm15 4 5 5M4 20l5-1L21 7l-4-4L5 15Z',
  trash: 'M3 6h18M9 6V4h6v2M5 6l1 14h12l1-14M10 10v6M14 10v6',
};
export default function HomeIcon({ name }: { name: HomeIconName }) {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
}
