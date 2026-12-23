import { ImageResponse } from 'next/og';
import { coinPath } from '@/lib/ui/coin';

export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

const AppleIcon = (): ImageResponse =>
  new ImageResponse(
    <svg width="180" height="180" viewBox="0 0 140 140" xmlns="http://www.w3.org/2000/svg">
      <rect x="0" y="0" width="140" height="140" fill="#0c3b3a" />
      <path d={coinPath(70, 49)} fill="#e9b53b" />
      <circle cx="70" cy="70" r="33" fill="#ffffff" />
      <path d="M37 70Q53.5 64 70 70T103 70A33 33 0 0 1 37 70Z" fill="#0f7c80" />
    </svg>,
    { ...size },
  );

export default AppleIcon;
