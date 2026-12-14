// Hairline icon set (1.5px strokes) drawn for Between Us.
import type { SVGProps } from "react";

type P = SVGProps<SVGSVGElement> & { size?: number };

function Svg({ size = 20, children, ...rest }: P & { children: React.ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...rest}>
      {children}
    </svg>
  );
}

export const IconHome = (p: P) => <Svg {...p}><path d="M4 10.5 12 4l8 6.5V20h-5.5v-5.5h-5V20H4z" /></Svg>;
export const IconTime = (p: P) => <Svg {...p}><circle cx="12" cy="12" r="8" /><path d="M12 7.5V12l3 2" /></Svg>;
export const IconChat = (p: P) => <Svg {...p}><path d="M4.5 5.5h15v10h-9l-4.5 3.5v-3.5h-1.5z" /></Svg>;
export const IconLeaf = (p: P) => <Svg {...p}><path d="M5 19c0-8 5-13 14-14-1 9-6 14-14 14Z" /><path d="M5 19 13 11" /></Svg>;
export const IconStar = (p: P) => <Svg {...p}><path d="m12 4 2.3 5 5.2.5-4 3.5 1.2 5.2L12 15.5 7.3 18.2l1.2-5.2-4-3.5 5.2-.5z" /></Svg>;
export const IconBell = (p: P) => <Svg {...p}><path d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 1.5H5z" /><path d="M10 20h4" /></Svg>;
export const IconSettings = (p: P) => <Svg {...p}><circle cx="12" cy="12" r="2.5" /><path d="M12 3.5v2M12 18.5v2M3.5 12h2M18.5 12h2M6 6l1.4 1.4M16.6 16.6 18 18M6 18l1.4-1.4M16.6 7.4 18 6" /></Svg>;
export const IconPlus = (p: P) => <Svg {...p}><path d="M12 5v14M5 12h14" /></Svg>;
export const IconSend = (p: P) => <Svg {...p}><path d="M5 12h12M12 6l6 6-6 6" className="rtl:-scale-x-100 origin-center" /></Svg>;
export const IconMic = (p: P) => <Svg {...p}><rect x="9" y="3.5" width="6" height="11" rx="3" /><path d="M6 11.5a6 6 0 0 0 12 0M12 17.5V21" /></Svg>;
export const IconImage = (p: P) => <Svg {...p}><rect x="4" y="5" width="16" height="14" rx="1.5" /><circle cx="9" cy="10" r="1.5" /><path d="m5 18 5-5 3 3 2-2 4 4" /></Svg>;
export const IconReply = (p: P) => <Svg {...p}><path d="M10 7 5 12l5 5M5 12h9a5 5 0 0 1 5 5v1" /></Svg>;
export const IconBookmark = (p: P) => <Svg {...p}><path d="M7 4.5h10V20l-5-3.5L7 20z" /></Svg>;
export const IconBookmarkFill = (p: P) => <Svg {...p}><path d="M7 4.5h10V20l-5-3.5L7 20z" fill="currentColor" /></Svg>;
export const IconTrash = (p: P) => <Svg {...p}><path d="M5 7h14M10 7V5h4v2M7 7l1 12.5h8L17 7" /></Svg>;
export const IconCheck = (p: P) => <Svg {...p}><path d="m5 12.5 4.5 4.5L19 7.5" /></Svg>;
export const IconX = (p: P) => <Svg {...p}><path d="M6 6l12 12M18 6 6 18" /></Svg>;
export const IconChevron = (p: P) => <Svg {...p}><path d="m9 6 6 6-6 6" className="rtl:-scale-x-100 origin-center" /></Svg>;
export const IconChevronBack = (p: P) => <Svg {...p}><path d="m15 6-6 6 6 6" className="rtl:-scale-x-100 origin-center" /></Svg>;
export const IconMore = (p: P) => <Svg {...p}><circle cx="6" cy="12" r=".8" fill="currentColor" /><circle cx="12" cy="12" r=".8" fill="currentColor" /><circle cx="18" cy="12" r=".8" fill="currentColor" /></Svg>;
export const IconSmile = (p: P) => <Svg {...p}><circle cx="12" cy="12" r="8" /><path d="M9 14.5a4 4 0 0 0 6 0M9.5 10h0M14.5 10h0" /></Svg>;
export const IconLock = (p: P) => <Svg {...p}><rect x="5.5" y="10.5" width="13" height="9" rx="1.5" /><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" /></Svg>;
export const IconPhone = (p: P) => <Svg {...p}><path d="M6 4.5h3l1.5 4-2 1.2a9 9 0 0 0 5.8 5.8l1.2-2 4 1.5v3a1.5 1.5 0 0 1-1.6 1.5A15 15 0 0 1 4.5 6.1 1.5 1.5 0 0 1 6 4.5Z" /></Svg>;
export const IconPin = (p: P) => <Svg {...p}><path d="M12 20s6-5.5 6-10a6 6 0 0 0-12 0c0 4.5 6 10 6 10Z" /><circle cx="12" cy="10" r="2" /></Svg>;
export const IconPlay = (p: P) => <Svg {...p}><path d="M8 5.5v13l10-6.5z" fill="currentColor" /></Svg>;
export const IconPause = (p: P) => <Svg {...p}><path d="M8 5.5v13M16 5.5v13" strokeWidth={2.5} /></Svg>;
export const IconLink = (p: P) => <Svg {...p}><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></Svg>;
export const IconCalendar = (p: P) => <Svg {...p}><rect x="4" y="5.5" width="16" height="14" rx="1.5" /><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" /></Svg>;
export const IconHeart = (p: P) => <Svg {...p}><path d="M12 19s-7-4.4-7-9.5A3.8 3.8 0 0 1 12 7.3a3.8 3.8 0 0 1 7 2.2C19 14.6 12 19 12 19Z" /></Svg>;
export const IconRefresh = (p: P) => <Svg {...p}><path d="M19 12a7 7 0 1 1-2.1-5M19 4.5V8h-3.5" /></Svg>;
