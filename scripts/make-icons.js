const sharp = require(require('path').join(__dirname, '../../frontend/node_modules/sharp'));
const out = require('path').join(__dirname, '../assets/images/') ;

// The website favicon glyph (cat-ear TV + play), with the screen cut out as a real hole.
const glyph = (color) => `
  <defs><mask id="m">
    <rect x="0" y="0" width="100" height="100" fill="#fff"/>
    <rect x="19" y="35" width="62" height="46" rx="11" fill="#000"/>
  </mask></defs>
  <g mask="url(#m)" fill="${color}">
    <path d="M12 42 L20 6 L46 26 Z M88 42 L80 6 L54 26 Z" stroke="${color}" stroke-width="6" stroke-linejoin="round"/>
    <rect x="6" y="22" width="88" height="72" rx="20"/>
  </g>
  <path d="M43 47 L62 58 L43 69 Z" fill="${color}" stroke="${color}" stroke-width="5" stroke-linejoin="round"/>`;

// glyph box ≈ 3..97 in its own 100 space; `frac` = share of the canvas it fills
const svg = ({ size, frac, bg, color = '#fff' }) => {
  const s = (size * frac) / 100;
  const off = (size - size * frac) / 2;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
    ${bg ? `<rect width="${size}" height="${size}" fill="${bg}"/>` : ''}
    <g transform="translate(${off} ${off + size * 0.01}) scale(${s})">${glyph(color)}</g></svg>`);
};
const png = (buf, file) => sharp(buf).png().toFile(out + file).then(() => console.log('wrote', file));

Promise.all([
  png(svg({ size: 1024, frac: 0.62, bg: '#000' }), 'icon.png'),                 // iOS / generic, full bleed
  png(svg({ size: 1024, frac: 0.5 }), 'android-icon-foreground.png'),            // inside the 66% safe zone
  png(svg({ size: 1024, frac: 0.5 }), 'android-icon-monochrome.png'),            // themed icons use alpha only
  png(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"><rect width="1024" height="1024" fill="#000"/></svg>'), 'android-icon-background.png'),
  png(svg({ size: 512, frac: 0.96 }), 'splash-icon.png'),
  png(svg({ size: 192, frac: 0.7, bg: '#000' }), 'favicon.png'),
]).catch((e) => { console.error(e); process.exit(1); });
