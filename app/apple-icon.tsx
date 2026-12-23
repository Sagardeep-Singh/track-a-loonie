import { ImageResponse } from 'next/og';
import { RING_SIDES, ringPath } from '@/lib/ui/ring';

export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

const PATH = ringPath(70, 41);

// spelled out because the image renderer has no `pathLength`
const PERIMETER = 2 * RING_SIDES * 41 * Math.sin(Math.PI / RING_SIDES);

const AppleIcon = (): ImageResponse =>
  new ImageResponse(
    <svg width="180" height="180" viewBox="0 0 140 140" xmlns="http://www.w3.org/2000/svg">
      <rect x="0" y="0" width="140" height="140" fill="#fbfdfc" />
      <path d={PATH} fill="none" stroke="#cfd8d6" strokeWidth="17" strokeLinejoin="round" />
      <path
        d={PATH}
        fill="none"
        stroke="#b07d12"
        strokeWidth="17"
        strokeLinejoin="round"
        strokeDasharray={`${0.72 * PERIMETER} ${PERIMETER}`}
      />
    </svg>,
    { ...size },
  );

export default AppleIcon;
