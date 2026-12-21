import sharp from 'sharp';
import { writeFileSync } from 'node:fs';

const iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <defs>
    <linearGradient id="bg" x1="96" y1="56" x2="928" y2="968" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#E6FF8F"/>
      <stop offset="0.52" stop-color="#C8FF3D"/>
      <stop offset="1" stop-color="#9BE218"/>
    </linearGradient>
    <radialGradient id="hi" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(230 130) rotate(48) scale(760 600)">
      <stop offset="0" stop-color="#FFFFFF" stop-opacity="0.36"/>
      <stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="shade" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(512 1024) scale(560 400)">
      <stop offset="0" stop-color="#5FA800" stop-opacity="0.34"/>
      <stop offset="1" stop-color="#5FA800" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1024" height="1024" fill="url(#bg)"/>
  <rect width="1024" height="1024" fill="url(#hi)"/>
  <rect width="1024" height="1024" fill="url(#shade)"/>
  <g fill="none" stroke="#080B07" stroke-width="118" stroke-linecap="round" stroke-linejoin="round">
    <path d="M512 790V282"/>
    <path d="M236 512L512 236L788 512"/>
  </g>
</svg>`;

const splashSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="2732" height="2732" viewBox="0 0 2732 2732">
  <defs>
    <radialGradient id="glow" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(1366 1320) scale(1250 1250)">
      <stop offset="0" stop-color="#C8FF3D" stop-opacity="0.17"/>
      <stop offset="0.55" stop-color="#C8FF3D" stop-opacity="0.045"/>
      <stop offset="1" stop-color="#C8FF3D" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="lime" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#E6FF8F"/>
      <stop offset="0.52" stop-color="#C8FF3D"/>
      <stop offset="1" stop-color="#9BE218"/>
    </linearGradient>
    <filter id="soft" x="-60%" y="-60%" width="220%" height="220%">
      <feGaussianBlur stdDeviation="70"/>
    </filter>
  </defs>
  <rect width="2732" height="2732" fill="#060807"/>
  <rect width="2732" height="2732" fill="url(#glow)"/>
  <rect x="1126" y="1116" width="480" height="480" rx="160" fill="#C8FF3D" opacity="0.2" filter="url(#soft)"/>
  <g transform="translate(1366 1356)">
    <g transform="translate(-232 -232)">
      <rect width="464" height="464" rx="138" fill="url(#lime)"/>
      <g transform="translate(232 232) scale(0.43) translate(-512 -512)" fill="none" stroke="#080B07" stroke-width="118" stroke-linecap="round" stroke-linejoin="round">
        <path d="M512 790V282"/>
        <path d="M236 512L512 236L788 512"/>
      </g>
    </g>
  </g>
</svg>`;

const iconOut = 'ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png';
await sharp(Buffer.from(iconSvg))
  .flatten({ background: '#C8FF3D' })
  .removeAlpha()
  .png({ compressionLevel: 9 })
  .toFile(iconOut);

const splash = await sharp(Buffer.from(splashSvg))
  .flatten({ background: '#060807' })
  .removeAlpha()
  .png({ palette: true, colors: 256, dither: 0.6, compressionLevel: 9, effort: 10 })
  .toBuffer();

for (const name of ['splash-2732x2732-1.png', 'splash-2732x2732-2.png', 'splash-2732x2732.png']) {
  writeFileSync(`ios/App/App/Assets.xcassets/Splash.imageset/${name}`, splash);
}

console.log('Created iOS app icon and launch screen images.');
