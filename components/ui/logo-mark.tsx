import { Ring } from '@/components/ui/ring';

/** The brand mark: the loonie's outline, mostly full, in brass. Matches app/icon.svg. */
export const LogoMark = ({ size = 28 }: { size?: number }): React.ReactElement => (
  <Ring share={0.72} status="close" size={size} />
);
