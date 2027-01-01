import Svg, { Path } from 'react-native-svg';

/** The providers' own marks, in their own colours (same drawings as on mewtv.cc). */
export function GoogleMark({ size = 20 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path fill="#EA4335" d="M12 5.04c1.64 0 3.12.56 4.28 1.66l3.2-3.2C17.52 1.68 14.96.6 12 .6 7.36.6 3.36 3.26 1.42 7.12l3.74 2.9C6.06 7.2 8.78 5.04 12 5.04z" />
      <Path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58l3.71 2.88c2.17-2 3.71-4.94 3.71-8.7z" />
      <Path fill="#FBBC05" d="M5.16 14.98A7.01 7.01 0 0 1 4.78 12c0-1.04.18-2.04.48-2.98L1.52 6.12A11.4 11.4 0 0 0 .6 12c0 1.84.44 3.58 1.22 5.12l3.34-2.14z" />
      <Path fill="#34A853" d="M12 23.4c3.24 0 5.96-1.07 7.95-2.91l-3.71-2.88c-1.07.72-2.44 1.15-4.24 1.15-3.22 0-5.94-2.16-6.92-5.08L1.74 16.58C3.68 20.66 7.56 23.4 12 23.4z" />
    </Svg>
  );
}

export function AniListMark({ size = 20 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        fill="#02A9FF"
        d="M24 17.53v2.421c0 .71-.391 1.101-1.1 1.101h-5l-.057-.165L11.84 3.736c.106-.502.46-.788 1.053-.788h2.422c.71 0 1.1.391 1.1 1.1v12.38H22.9c.71 0 1.1.392 1.1 1.101zM11.034 2.947l6.337 18.104h-4.918l-1.052-3.131H6.019l-1.077 3.131H0L6.361 2.948h4.673zm-.66 10.96-1.69-5.014-1.703 5.015h3.394z"
      />
    </Svg>
  );
}
