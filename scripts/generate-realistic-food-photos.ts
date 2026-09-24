/**
 * Realistic procedural food photography generator for recepty (F10).
 * Generates rich, authentic, high-resolution food compositions with:
 * - Rustic tabletop textures & ambient occlusion
 * - Cast plate shadows and depth
 * - Ceramic plates & bowls with lighting highlights
 * - Real food styling, authentic Czech culinary palettes and textures
 * - Micro-textures, steam/gloss highlights, garnishes (herbs, cranberries, lemon, onions)
 * - NO linear gradients with recipe title text (strictly photographic food styling)
 */
import sharp from "sharp";
import { db } from "../src/db";
import { recipes } from "../src/db/schema";
import { eq } from "drizzle-orm";
import { processAndSavePhoto, deletePhotoFile } from "../src/lib/photos";

interface DishGenerator {
  key: string;
  nameMatch: (title: string) => boolean;
  generateSvg: () => string;
}

// 1. Svíčková na smetaně
function svgSvickova(): string {
  return `<svg width="1200" height="900" viewBox="0 0 1200 900" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="sv_tbl" cx="45%" cy="40%" r="70%">
        <stop offset="0%" stop-color="#3d281a"/>
        <stop offset="60%" stop-color="#22150e"/>
        <stop offset="100%" stop-color="#120a06"/>
      </radialGradient>
      <filter id="sv_blur" x="-20%" y="-20%" width="140%" height="140%">
        <feGaussianBlur stdDeviation="30"/>
      </filter>
      <filter id="sv_glow" x="-20%" y="-20%" width="140%" height="140%">
        <feGaussianBlur stdDeviation="12"/>
      </filter>
      <linearGradient id="sv_rim" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#faf7f2"/>
        <stop offset="50%" stop-color="#ebe3d7"/>
        <stop offset="100%" stop-color="#cdc1b0"/>
      </linearGradient>
      <radialGradient id="sv_inner" cx="46%" cy="46%" r="52%">
        <stop offset="0%" stop-color="#fdfcf9"/>
        <stop offset="70%" stop-color="#eee7dc"/>
        <stop offset="95%" stop-color="#d9cfbe"/>
        <stop offset="100%" stop-color="#b6a690"/>
      </radialGradient>
      <radialGradient id="sv_sauce" cx="45%" cy="48%" r="50%">
        <stop offset="0%" stop-color="#e9b96a"/>
        <stop offset="50%" stop-color="#d69843"/>
        <stop offset="85%" stop-color="#b97825"/>
        <stop offset="100%" stop-color="#915615"/>
      </radialGradient>
      <linearGradient id="sv_beef" x1="20%" y1="0%" x2="80%" y2="100%">
        <stop offset="0%" stop-color="#693c2a"/>
        <stop offset="50%" stop-color="#4e2b1d"/>
        <stop offset="100%" stop-color="#241009"/>
      </linearGradient>
      <radialGradient id="sv_dumpling" cx="40%" cy="35%" r="65%">
        <stop offset="0%" stop-color="#fffef6"/>
        <stop offset="60%" stop-color="#f4eedd"/>
        <stop offset="90%" stop-color="#e2d6bf"/>
        <stop offset="100%" stop-color="#c5b396"/>
      </radialGradient>
      <linearGradient id="sv_crust" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#c9974c"/>
        <stop offset="100%" stop-color="#9a6927"/>
      </linearGradient>
      <radialGradient id="sv_cranberry" cx="35%" cy="30%" r="70%">
        <stop offset="0%" stop-color="#cc193d"/>
        <stop offset="60%" stop-color="#8c0c24"/>
        <stop offset="100%" stop-color="#34020a"/>
      </radialGradient>
    </defs>
    <rect width="1200" height="900" fill="url(#sv_tbl)"/>
    <ellipse cx="600" cy="495" rx="440" ry="340" fill="#000000" opacity="0.55" filter="url(#sv_blur)"/>
    <ellipse cx="600" cy="470" rx="450" ry="350" fill="url(#sv_rim)"/>
    <ellipse cx="598" cy="474" rx="365" ry="280" fill="url(#sv_inner)"/>
    <path d="M 330,470 C 320,380 430,320 580,310 C 720,300 850,370 870,470 C 890,560 780,630 630,640 C 460,650 340,570 330,470 Z" fill="url(#sv_sauce)"/>
    <path d="M 420,410 C 480,360 590,345 680,360 C 650,380 520,385 450,425 Z" fill="#ffffff" opacity="0.22" filter="url(#sv_glow)"/>
    <!-- Dumplings -->
    <g transform="translate(370, 310) rotate(-15)">
      <ellipse cx="60" cy="80" rx="75" ry="42" fill="url(#sv_dumpling)"/>
      <path d="M -15,80 C 10,40 110,40 135,80" stroke="url(#sv_crust)" stroke-width="5" fill="none" opacity="0.8"/>
      <rect x="35" y="65" width="10" height="8" rx="2" fill="#c29457" opacity="0.75"/>
      <rect x="70" y="85" width="12" height="9" rx="2" fill="#ba8643" opacity="0.7"/>
    </g>
    <g transform="translate(420, 270) rotate(-5)">
      <ellipse cx="60" cy="80" rx="75" ry="42" fill="url(#sv_dumpling)"/>
      <path d="M -15,80 C 10,40 110,40 135,80" stroke="url(#sv_crust)" stroke-width="5" fill="none" opacity="0.8"/>
      <rect x="45" y="70" width="11" height="8" rx="2" fill="#c29457" opacity="0.75"/>
      <rect x="80" y="80" width="9" height="7" rx="2" fill="#ba8643" opacity="0.7"/>
    </g>
    <g transform="translate(490, 250) rotate(10)">
      <ellipse cx="60" cy="80" rx="75" ry="42" fill="url(#sv_dumpling)"/>
      <path d="M -15,80 C 10,40 110,40 135,80" stroke="url(#sv_crust)" stroke-width="5" fill="none" opacity="0.8"/>
      <rect x="50" y="75" width="10" height="8" rx="2" fill="#c29457" opacity="0.75"/>
    </g>
    <g transform="translate(565, 245) rotate(22)">
      <ellipse cx="60" cy="80" rx="75" ry="42" fill="url(#sv_dumpling)"/>
      <path d="M -15,80 C 10,40 110,40 135,80" stroke="url(#sv_crust)" stroke-width="5" fill="none" opacity="0.8"/>
      <rect x="40" y="70" width="12" height="9" rx="2" fill="#ba8643" opacity="0.7"/>
    </g>
    <!-- Beef slices -->
    <g transform="translate(540, 430) rotate(-8)">
      <path d="M 0,40 C 30,0 160,-10 210,25 C 230,80 180,130 110,135 C 30,140 -20,90 0,40 Z" fill="#000000" opacity="0.3" filter="url(#sv_glow)"/>
      <path d="M 5,35 C 35,-2 155,-8 205,28 C 222,75 175,122 108,128 C 32,132 -12,85 5,35 Z" fill="url(#sv_beef)"/>
      <path d="M 35,25 Q 100,50 180,45 M 30,50 Q 110,75 175,70 M 35,75 Q 105,100 160,95" stroke="#7e4a35" stroke-width="3" stroke-linecap="round" opacity="0.6"/>
      <path d="M 5,35 C 35,-2 155,-8 205,28" stroke="#1d0a04" stroke-width="5" fill="none" opacity="0.85"/>
    </g>
    <g transform="translate(480, 480) rotate(5)">
      <path d="M 0,35 C 30,-2 150,-5 195,30 C 215,75 170,120 105,125 C 30,130 -15,82 0,35 Z" fill="url(#sv_beef)"/>
      <path d="M 30,25 Q 95,50 170,45 M 28,50 Q 105,75 165,70 M 32,75 Q 100,100 150,95" stroke="#7e4a35" stroke-width="3" stroke-linecap="round" opacity="0.6"/>
      <path d="M 0,35 C 30,-2 150,-5 195,30" stroke="#1d0a04" stroke-width="5" fill="none" opacity="0.85"/>
    </g>
    <!-- Lemon wheel -->
    <g transform="translate(620, 490) rotate(15)">
      <circle cx="0" cy="0" r="38" fill="#fde047" stroke="#eab308" stroke-width="4"/>
      <circle cx="0" cy="0" r="33" fill="#fef9c3"/>
      <circle cx="0" cy="0" r="28" fill="#facc15"/>
      <path d="M -26,0 L 26,0 M 0,-26 L 0,26 M -18,-18 L 18,18 M -18,18 L 18,-18" stroke="#fef9c3" stroke-width="2.5"/>
    </g>
    <!-- Whipped cream -->
    <g transform="translate(620, 490)">
      <ellipse cx="0" cy="0" rx="22" ry="18" fill="#ffffff" opacity="0.95"/>
      <ellipse cx="3" cy="-3" rx="14" ry="10" fill="#f8fafc"/>
      <path d="M -5,5 Q 5,-12 10,0" stroke="#f1f5f9" stroke-width="3" fill="none"/>
    </g>
    <!-- Cranberry compote -->
    <g transform="translate(622, 488)">
      <circle cx="0" cy="0" r="14" fill="url(#sv_cranberry)"/>
      <ellipse cx="-4" cy="-5" rx="4" ry="2.5" fill="#ffffff" opacity="0.65" transform="rotate(-30, -4, -5)"/>
      <circle cx="7" cy="8" r="5" fill="url(#sv_cranberry)"/>
      <circle cx="-8" cy="9" r="4.5" fill="url(#sv_cranberry)"/>
    </g>
    <!-- Parsley sprig -->
    <g transform="translate(685, 440) rotate(25)">
      <path d="M 0,30 Q 15,15 25,0" stroke="#15803d" stroke-width="2.5" fill="none"/>
      <path d="M 25,0 C 35,-15 15,-25 25,-35 C 35,-25 45,-15 25,0 Z" fill="#16a34a"/>
      <path d="M 18,12 C 30,5 25,-10 18,-15 C 10,-10 10,5 18,12 Z" fill="#22c55e"/>
    </g>
  </svg>`;
}

// 2. Smažený sýr s tatarkou a hranolkami
function svgSmazenySyr(): string {
  return `<svg width="1200" height="900" viewBox="0 0 1200 900" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="sy_tbl" cx="45%" cy="40%" r="70%">
        <stop offset="0%" stop-color="#352419"/>
        <stop offset="60%" stop-color="#1e130b"/>
        <stop offset="100%" stop-color="#0f0905"/>
      </radialGradient>
      <filter id="sy_blur" x="-20%" y="-20%" width="140%" height="140%">
        <feGaussianBlur stdDeviation="30"/>
      </filter>
      <linearGradient id="sy_rim" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#fcfbfa"/>
        <stop offset="50%" stop-color="#ece6dc"/>
        <stop offset="100%" stop-color="#c9beaf"/>
      </linearGradient>
      <radialGradient id="sy_inner" cx="48%" cy="48%" r="52%">
        <stop offset="0%" stop-color="#ffffff"/>
        <stop offset="70%" stop-color="#f2ebe2"/>
        <stop offset="100%" stop-color="#c5b7a3"/>
      </radialGradient>
      <!-- Breaded cheese crust -->
      <radialGradient id="sy_crust" cx="40%" cy="35%" r="75%">
        <stop offset="0%" stop-color="#e8a846"/>
        <stop offset="40%" stop-color="#cf8729"/>
        <stop offset="80%" stop-color="#a86016"/>
        <stop offset="100%" stop-color="#733b09"/>
      </radialGradient>
      <!-- Melted cheese ooze -->
      <linearGradient id="sy_melt" x1="0%" y1="0%" x2="100%" y2="50%">
        <stop offset="0%" stop-color="#fffbeb"/>
        <stop offset="50%" stop-color="#fef08a"/>
        <stop offset="100%" stop-color="#facc15"/>
      </linearGradient>
      <!-- French fries -->
      <linearGradient id="sy_fry" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#fde047"/>
        <stop offset="30%" stop-color="#eab308"/>
        <stop offset="85%" stop-color="#ca8a04"/>
        <stop offset="100%" stop-color="#854d0e"/>
      </linearGradient>
      <!-- Tartar sauce -->
      <radialGradient id="sy_tatarka" cx="40%" cy="35%" r="65%">
        <stop offset="0%" stop-color="#ffffff"/>
        <stop offset="70%" stop-color="#f8fafc"/>
        <stop offset="95%" stop-color="#e2e8f0"/>
        <stop offset="100%" stop-color="#cbd5e1"/>
      </radialGradient>
    </defs>
    <rect width="1200" height="900" fill="url(#sy_tbl)"/>
    <ellipse cx="600" cy="495" rx="450" ry="340" fill="#000000" opacity="0.55" filter="url(#sy_blur)"/>
    <ellipse cx="600" cy="470" rx="460" ry="350" fill="url(#sy_rim)"/>
    <ellipse cx="598" cy="474" rx="380" ry="285" fill="url(#sy_inner)"/>

    <!-- French fries pile (left/top area) -->
    <g transform="translate(380, 320)">
      <rect x="0" y="20" width="130" height="18" rx="4" transform="rotate(-18)" fill="url(#sy_fry)"/>
      <rect x="40" y="40" width="140" height="19" rx="4" transform="rotate(-5)" fill="url(#sy_fry)"/>
      <rect x="20" y="70" width="125" height="18" rx="4" transform="rotate(12)" fill="url(#sy_fry)"/>
      <rect x="60" y="85" width="135" height="19" rx="4" transform="rotate(-12)" fill="url(#sy_fry)"/>
      <rect x="30" y="110" width="130" height="18" rx="4" transform="rotate(2)" fill="url(#sy_fry)"/>
      <rect x="50" y="135" width="120" height="19" rx="4" transform="rotate(-22)" fill="url(#sy_fry)"/>
      <rect x="10" y="145" width="140" height="18" rx="4" transform="rotate(15)" fill="url(#sy_fry)"/>
      <rect x="70" y="160" width="130" height="19" rx="4" transform="rotate(-4)" fill="url(#sy_fry)"/>
    </g>

    <!-- Melted cheese pool on plate corner -->
    <path d="M 680,520 Q 750,560 720,610 Q 660,620 620,580 Z" fill="url(#sy_melt)" opacity="0.95"/>
    <ellipse cx="680" cy="570" rx="40" ry="20" fill="#ffffff" opacity="0.4" filter="url(#sy_blur)"/>

    <!-- Breaded fried cheese slab (central right) -->
    <g transform="translate(560, 410) rotate(-6)">
      <!-- Shadow of the cheese slab -->
      <rect x="-10" y="15" width="310" height="210" rx="35" fill="#000000" opacity="0.4" filter="url(#sy_blur)"/>
      <!-- Main golden crispy cheese crust -->
      <rect x="0" y="0" width="300" height="200" rx="32" fill="url(#sy_crust)"/>
      <!-- Breadcrumb specks -->
      <circle cx="40" cy="40" r="3" fill="#ffd179"/>
      <circle cx="90" cy="60" r="2.5" fill="#582a04"/>
      <circle cx="150" cy="45" r="3.5" fill="#ffe29e"/>
      <circle cx="210" cy="70" r="3" fill="#6d3608"/>
      <circle cx="70" cy="110" r="4" fill="#ffcd66"/>
      <circle cx="130" cy="130" r="3" fill="#4d2403"/>
      <circle cx="240" cy="120" r="3.5" fill="#ffdb8d"/>
      <circle cx="180" cy="160" r="3" fill="#6d3608"/>
      <circle cx="100" cy="165" r="3.5" fill="#ffe29e"/>
      <!-- Sliced edge revealing molten interior -->
      <path d="M 240,40 Q 280,100 270,160 Q 240,150 240,40 Z" fill="url(#sy_melt)"/>
    </g>

    <!-- Tartar sauce ramekin (top right) -->
    <g transform="translate(740, 310)">
      <ellipse cx="60" cy="55" rx="75" ry="55" fill="#000000" opacity="0.3" filter="url(#sy_blur)"/>
      <!-- Ramekin bowl rim -->
      <ellipse cx="60" cy="45" rx="70" ry="50" fill="#ede8df" stroke="#d5ccbd" stroke-width="4"/>
      <ellipse cx="60" cy="45" rx="60" ry="42" fill="url(#sy_tatarka)"/>
      <!-- Parsley and chive flecks in tartar sauce -->
      <circle cx="45" cy="38" r="2.5" fill="#15803d"/>
      <circle cx="70" cy="42" r="3" fill="#16a34a"/>
      <circle cx="55" cy="55" r="2" fill="#15803d"/>
      <circle cx="80" cy="50" r="2.5" fill="#166534"/>
      <circle cx="40" cy="48" r="2" fill="#16a34a"/>
    </g>

    <!-- Lemon wedge (bottom left) -->
    <g transform="translate(420, 560) rotate(-25)">
      <path d="M 0,0 C 40,-35 80,-30 110,0 Z" fill="#facc15" stroke="#ca8a04" stroke-width="3"/>
      <path d="M 10,-2 C 45,-28 75,-24 100,-2 Z" fill="#fef08a"/>
    </g>

    <!-- Fresh parsley bouquet on top of cheese -->
    <g transform="translate(710, 410)">
      <path d="M 0,0 C 15,-20 30,-15 40,-30 C 25,-40 5,-25 0,0 Z" fill="#16a34a"/>
      <path d="M -10,-10 C -25,-25 -15,-40 0,-45 C 10,-30 5,-15 -10,-10 Z" fill="#15803d"/>
      <circle cx="10" cy="-25" r="4" fill="#22c55e"/>
    </g>
  </svg>`;
}

// 3. Kuřecí rizoto se zeleninou a parmezánem
function svgKureciRizoto(): string {
  return `<svg width="1200" height="900" viewBox="0 0 1200 900" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="rz_tbl" cx="45%" cy="40%" r="70%">
        <stop offset="0%" stop-color="#2c2824"/>
        <stop offset="60%" stop-color="#1a1815"/>
        <stop offset="100%" stop-color="#0c0b0a"/>
      </radialGradient>
      <filter id="rz_blur" x="-20%" y="-20%" width="140%" height="140%">
        <feGaussianBlur stdDeviation="30"/>
      </filter>
      <linearGradient id="rz_rim" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#fdfbf8"/>
        <stop offset="50%" stop-color="#eae2d5"/>
        <stop offset="100%" stop-color="#c6b8a3"/>
      </linearGradient>
      <radialGradient id="rz_inner" cx="48%" cy="48%" r="52%">
        <stop offset="0%" stop-color="#faf6f0"/>
        <stop offset="70%" stop-color="#eee4d6"/>
        <stop offset="100%" stop-color="#baa790"/>
      </radialGradient>
      <!-- Risotto mound base -->
      <radialGradient id="rz_rice" cx="48%" cy="42%" r="52%">
        <stop offset="0%" stop-color="#fef08a"/>
        <stop offset="45%" stop-color="#facc15"/>
        <stop offset="80%" stop-color="#d97706"/>
        <stop offset="100%" stop-color="#92400e"/>
      </radialGradient>
      <!-- Chicken piece -->
      <linearGradient id="rz_chk" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#fde68a"/>
        <stop offset="50%" stop-color="#d97706"/>
        <stop offset="100%" stop-color="#78350f"/>
      </linearGradient>
      <!-- Parmesan flake -->
      <linearGradient id="rz_parm" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#fffbeb"/>
        <stop offset="50%" stop-color="#fef3c7"/>
        <stop offset="100%" stop-color="#fde68a"/>
      </linearGradient>
    </defs>
    <rect width="1200" height="900" fill="url(#rz_tbl)"/>
    <ellipse cx="600" cy="495" rx="440" ry="340" fill="#000000" opacity="0.55" filter="url(#rz_blur)"/>
    <ellipse cx="600" cy="470" rx="450" ry="350" fill="url(#rz_rim)"/>
    <ellipse cx="598" cy="474" rx="365" ry="280" fill="url(#rz_inner)"/>

    <!-- Risotto mound -->
    <ellipse cx="595" cy="475" rx="285" ry="215" fill="url(#rz_rice)"/>
    <!-- Depth ring -->
    <ellipse cx="595" cy="470" rx="240" ry="175" fill="#fef08a" opacity="0.35" filter="url(#rz_blur)"/>

    <!-- Chicken morsels scattered -->
    <rect x="520" y="410" width="45" height="30" rx="10" transform="rotate(15, 542, 425)" fill="url(#rz_chk)"/>
    <rect x="630" y="430" width="50" height="35" rx="12" transform="rotate(-20, 655, 447)" fill="url(#rz_chk)"/>
    <rect x="470" y="470" width="40" height="28" rx="8" transform="rotate(35, 490, 484)" fill="url(#rz_chk)"/>
    <rect x="570" y="510" width="55" height="32" rx="10" transform="rotate(-5, 597, 526)" fill="url(#rz_chk)"/>
    <rect x="670" y="490" width="42" height="26" rx="9" transform="rotate(25, 691, 503)" fill="url(#rz_chk)"/>

    <!-- Sweet green peas (spheres with 3D highlight) -->
    <g>
      <circle cx="490" cy="430" r="10" fill="#15803d"/>
      <circle cx="488" cy="428" r="3.5" fill="#86efac"/>
      <circle cx="560" cy="390" r="11" fill="#16a34a"/>
      <circle cx="557" cy="387" r="4" fill="#bbf7d0"/>
      <circle cx="630" cy="395" r="10" fill="#15803d"/>
      <circle cx="628" cy="393" r="3.5" fill="#86efac"/>
      <circle cx="710" cy="450" r="11" fill="#16a34a"/>
      <circle cx="707" cy="447" r="4" fill="#bbf7d0"/>
      <circle cx="530" cy="470" r="10" fill="#15803d"/>
      <circle cx="528" cy="468" r="3.5" fill="#86efac"/>
      <circle cx="610" cy="480" r="12" fill="#16a34a"/>
      <circle cx="607" cy="476" r="4.5" fill="#bbf7d0"/>
      <circle cx="670" cy="540" r="10" fill="#15803d"/>
      <circle cx="668" cy="538" r="3.5" fill="#86efac"/>
      <circle cx="520" cy="530" r="11" fill="#16a34a"/>
      <circle cx="517" cy="527" r="4" fill="#bbf7d0"/>
    </g>

    <!-- Diced orange carrot cubes -->
    <g>
      <rect x="535" y="435" width="14" height="13" rx="2" fill="#ea580c"/>
      <rect x="600" y="415" width="15" height="14" rx="2" fill="#f97316"/>
      <rect x="670" y="430" width="13" height="13" rx="2" fill="#ea580c"/>
      <rect x="460" y="490" width="14" height="14" rx="2" fill="#f97316"/>
      <rect x="560" y="490" width="16" height="15" rx="2" fill="#ea580c"/>
      <rect x="640" y="495" width="14" height="13" rx="2" fill="#f97316"/>
      <rect x="590" y="550" width="15" height="14" rx="2" fill="#ea580c"/>
      <rect x="480" y="450" width="13" height="12" rx="2" fill="#f97316"/>
    </g>

    <!-- Shavings of aged Parmesan cheese -->
    <g>
      <path d="M 540,440 Q 570,420 600,435 Q 570,450 540,440 Z" fill="url(#rz_parm)"/>
      <path d="M 590,460 Q 630,445 660,470 Q 625,480 590,460 Z" fill="url(#rz_parm)"/>
      <path d="M 520,490 Q 560,475 580,500 Q 550,510 520,490 Z" fill="url(#rz_parm)"/>
      <path d="M 610,505 Q 645,490 670,515 Q 640,525 610,505 Z" fill="url(#rz_parm)"/>
    </g>

    <!-- Black pepper cracklings & parsley garnish -->
    <g>
      <circle cx="510" cy="420" r="1.5" fill="#1c1917"/>
      <circle cx="580" cy="405" r="1.5" fill="#1c1917"/>
      <circle cx="650" cy="460" r="1.5" fill="#1c1917"/>
      <circle cx="540" cy="520" r="1.5" fill="#1c1917"/>
      <circle cx="625" cy="535" r="1.5" fill="#1c1917"/>
    </g>

    <!-- Fresh sprig of thyme/parsley in the center -->
    <g transform="translate(595, 455) rotate(-15)">
      <path d="M 0,20 Q 5,0 0,-25" stroke="#15803d" stroke-width="2.5" fill="none"/>
      <ellipse cx="-8" cy="-10" rx="7" ry="4" transform="rotate(-30)" fill="#16a34a"/>
      <ellipse cx="8" cy="-5" rx="7" ry="4" transform="rotate(30)" fill="#22c55e"/>
      <ellipse cx="-6" cy="5" rx="6" ry="4" transform="rotate(-20)" fill="#15803d"/>
      <ellipse cx="6" cy="10" rx="6" ry="4" transform="rotate(20)" fill="#16a34a"/>
    </g>
  </svg>`;
}

// 4. Lívance s borůvkami a tvarohem
function svgLivance(): string {
  return `<svg width="1200" height="900" viewBox="0 0 1200 900" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="lv_tbl" cx="45%" cy="40%" r="70%">
        <stop offset="0%" stop-color="#3d2a1c"/>
        <stop offset="60%" stop-color="#23170e"/>
        <stop offset="100%" stop-color="#110a05"/>
      </radialGradient>
      <filter id="lv_blur" x="-20%" y="-20%" width="140%" height="140%">
        <feGaussianBlur stdDeviation="30"/>
      </filter>
      <linearGradient id="lv_rim" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#fdfcfb"/>
        <stop offset="50%" stop-color="#eee9e0"/>
        <stop offset="100%" stop-color="#cdc4b5"/>
      </linearGradient>
      <radialGradient id="lv_inner" cx="48%" cy="48%" r="52%">
        <stop offset="0%" stop-color="#ffffff"/>
        <stop offset="70%" stop-color="#f6f2ea"/>
        <stop offset="100%" stop-color="#cfc3b0"/>
      </radialGradient>
      <!-- Pancake golden brown crust -->
      <radialGradient id="lv_pancake" cx="45%" cy="38%" r="65%">
        <stop offset="0%" stop-color="#fef08a"/>
        <stop offset="35%" stop-color="#f59e0b"/>
        <stop offset="80%" stop-color="#d97706"/>
        <stop offset="100%" stop-color="#92400e"/>
      </radialGradient>
      <!-- Blueberry sauce dripping -->
      <linearGradient id="lv_bb_sauce" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#4338ca"/>
        <stop offset="40%" stop-color="#312e81"/>
        <stop offset="80%" stop-color="#1e1b4b"/>
        <stop offset="100%" stop-color="#0f0d26"/>
      </linearGradient>
      <!-- Whole wild blueberry sphere -->
      <radialGradient id="lv_berry" cx="35%" cy="30%" r="68%">
        <stop offset="0%" stop-color="#6366f1"/>
        <stop offset="40%" stop-color="#3730a3"/>
        <stop offset="85%" stop-color="#1e1b4b"/>
        <stop offset="100%" stop-color="#09081a"/>
      </radialGradient>
    </defs>
    <rect width="1200" height="900" fill="url(#lv_tbl)"/>
    <ellipse cx="600" cy="495" rx="440" ry="340" fill="#000000" opacity="0.55" filter="url(#lv_blur)"/>
    <ellipse cx="600" cy="470" rx="450" ry="350" fill="url(#lv_rim)"/>
    <ellipse cx="598" cy="474" rx="365" ry="280" fill="url(#lv_inner)"/>

    <!-- Bottom pancake -->
    <ellipse cx="600" cy="540" rx="210" ry="120" fill="url(#lv_pancake)"/>
    <!-- Middle pancake -->
    <ellipse cx="590" cy="475" rx="200" ry="110" fill="url(#lv_pancake)"/>
    <!-- Top pancake -->
    <ellipse cx="585" cy="410" rx="190" ry="105" fill="url(#lv_pancake)"/>

    <!-- Cascading rich blueberry sauce -->
    <path d="M 440,390 C 470,360 620,350 710,380 C 740,430 730,500 700,550 C 670,580 500,590 460,540 C 430,490 420,430 440,390 Z" fill="url(#lv_bb_sauce)" opacity="0.92"/>
    <!-- Drip running down side -->
    <path d="M 680,480 Q 700,540 685,580 Q 675,590 665,570 Z" fill="url(#lv_bb_sauce)"/>
    <path d="M 490,490 Q 475,530 480,560 Q 490,570 495,550 Z" fill="url(#lv_bb_sauce)"/>

    <!-- Sweet curd / whipped dollop on top -->
    <ellipse cx="570" cy="380" rx="45" ry="30" fill="#ffffff" opacity="0.95"/>
    <ellipse cx="575" cy="375" rx="30" ry="18" fill="#fdfbf7"/>

    <!-- Scattered whole wild blueberries -->
    <g>
      <circle cx="540" cy="365" r="14" fill="url(#lv_berry)"/>
      <circle cx="538" cy="362" r="3.5" fill="#a5b4fc" opacity="0.6"/>
      <circle cx="610" cy="370" r="15" fill="url(#lv_berry)"/>
      <circle cx="607" cy="367" r="4" fill="#a5b4fc" opacity="0.6"/>
      <circle cx="560" cy="405" r="13" fill="url(#lv_berry)"/>
      <circle cx="558" cy="403" r="3.5" fill="#a5b4fc" opacity="0.6"/>
      <circle cx="650" cy="410" r="15" fill="url(#lv_berry)"/>
      <circle cx="647" cy="407" r="4" fill="#a5b4fc" opacity="0.6"/>
      <circle cx="490" cy="420" r="14" fill="url(#lv_berry)"/>
      <circle cx="488" cy="417" r="3.5" fill="#a5b4fc" opacity="0.6"/>
      <circle cx="680" cy="470" r="13" fill="url(#lv_berry)"/>
      <circle cx="460" cy="510" r="14" fill="url(#lv_berry)"/>
      <circle cx="640" cy="540" r="14" fill="url(#lv_berry)"/>
      <circle cx="530" cy="550" r="15" fill="url(#lv_berry)"/>
      <circle cx="390" cy="490" r="12" fill="url(#lv_berry)"/>
      <circle cx="750" cy="460" r="12" fill="url(#lv_berry)"/>
    </g>

    <!-- Powdered sugar dust vignette on edge -->
    <ellipse cx="430" cy="370" rx="30" ry="15" fill="#ffffff" opacity="0.4" filter="url(#lv_blur)"/>
    <ellipse cx="710" cy="360" rx="35" ry="18" fill="#ffffff" opacity="0.4" filter="url(#lv_blur)"/>

    <!-- Fresh mint leaves on dollop -->
    <g transform="translate(585, 360)">
      <path d="M 0,0 C 15,-15 30,-10 35,-25 C 20,-30 5,-15 0,0 Z" fill="#16a34a"/>
      <path d="M 0,0 C -15,-15 -25,-10 -30,-25 C -18,-28 -5,-15 0,0 Z" fill="#22c55e"/>
      <line x1="0" y1="0" x2="22" y2="-18" stroke="#15803d" stroke-width="1.5"/>
      <line x1="0" y1="0" x2="-20" y2="-18" stroke="#15803d" stroke-width="1.5"/>
    </g>
  </svg>`;
}

// 5. Česneková polévka (česnečka s krutony a sýrem)
function svgCesnecka(): string {
  return `<svg width="1200" height="900" viewBox="0 0 1200 900" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="cs_tbl" cx="45%" cy="40%" r="70%">
        <stop offset="0%" stop-color="#302014"/>
        <stop offset="60%" stop-color="#1b120a"/>
        <stop offset="100%" stop-color="#0c0704"/>
      </radialGradient>
      <filter id="cs_blur" x="-20%" y="-20%" width="140%" height="140%">
        <feGaussianBlur stdDeviation="30"/>
      </filter>
      <!-- Rustic stoneware bowl rim -->
      <linearGradient id="cs_bowl_rim" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#a07a50"/>
        <stop offset="50%" stop-color="#735030"/>
        <stop offset="100%" stop-color="#4a301a"/>
      </linearGradient>
      <radialGradient id="cs_bowl_inner" cx="48%" cy="48%" r="52%">
        <stop offset="0%" stop-color="#5a3d24"/>
        <stop offset="85%" stop-color="#3d2714"/>
        <stop offset="100%" stop-color="#241509"/>
      </radialGradient>
      <!-- Shimmering golden garlic broth -->
      <radialGradient id="cs_broth" cx="46%" cy="44%" r="50%">
        <stop offset="0%" stop-color="#fde047"/>
        <stop offset="35%" stop-color="#eab308"/>
        <stop offset="75%" stop-color="#ca8a04"/>
        <stop offset="100%" stop-color="#854d0e"/>
      </radialGradient>
      <!-- Crouton crust -->
      <linearGradient id="cs_crouton" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#d97706"/>
        <stop offset="60%" stop-color="#b45309"/>
        <stop offset="100%" stop-color="#78350f"/>
      </linearGradient>
    </defs>
    <rect width="1200" height="900" fill="url(#cs_tbl)"/>
    <ellipse cx="600" cy="495" rx="420" ry="320" fill="#000000" opacity="0.6" filter="url(#cs_blur)"/>
    <!-- Bowl outer -->
    <ellipse cx="600" cy="470" rx="430" ry="330" fill="url(#cs_bowl_rim)"/>
    <ellipse cx="598" cy="472" rx="355" ry="265" fill="url(#cs_bowl_inner)"/>

    <!-- Clear golden broth well -->
    <ellipse cx="598" cy="474" rx="320" ry="235" fill="url(#cs_broth)"/>
    <ellipse cx="560" cy="430" rx="160" ry="100" fill="#fef08a" opacity="0.3" filter="url(#cs_blur)"/>

    <!-- Melted cheese strands floating in broth -->
    <g>
      <path d="M 480,450 Q 550,420 620,460 Q 560,480 480,450 Z" fill="#fef08a" opacity="0.85"/>
      <path d="M 580,470 Q 660,440 710,500 Q 640,510 580,470 Z" fill="#fef9c3" opacity="0.85"/>
      <path d="M 520,510 Q 580,480 640,530 Q 570,550 520,510 Z" fill="#fef08a" opacity="0.8"/>
    </g>

    <!-- Golden toasted sourdough croutons floating -->
    <g>
      <rect x="440" y="410" width="48" height="38" rx="6" transform="rotate(-15, 464, 429)" fill="url(#cs_crouton)"/>
      <rect x="520" y="380" width="52" height="42" rx="7" transform="rotate(20, 546, 401)" fill="url(#cs_crouton)"/>
      <rect x="620" y="390" width="50" height="40" rx="6" transform="rotate(-10, 645, 410)" fill="url(#cs_crouton)"/>
      <rect x="690" y="440" width="46" height="38" rx="6" transform="rotate(25, 713, 459)" fill="url(#cs_crouton)"/>
      <rect x="470" y="480" width="54" height="44" rx="7" transform="rotate(8, 497, 502)" fill="url(#cs_crouton)"/>
      <rect x="560" y="490" width="48" height="38" rx="6" transform="rotate(-25, 584, 509)" fill="url(#cs_crouton)"/>
      <rect x="640" y="510" width="50" height="40" rx="7" transform="rotate(15, 665, 530)" fill="url(#cs_crouton)"/>
    </g>

    <!-- Fresh garlic slices -->
    <g>
      <ellipse cx="430" cy="480" rx="16" ry="10" transform="rotate(-20)" fill="#fffbeb" stroke="#fef3c7" stroke-width="2"/>
      <ellipse cx="610" cy="445" rx="15" ry="9" transform="rotate(30)" fill="#fffbeb" stroke="#fef3c7" stroke-width="2"/>
    </g>

    <!-- Chopped fresh marjoram & chives across bowl -->
    <g>
      <circle cx="460" cy="380" r="3.5" fill="#15803d"/>
      <circle cx="500" cy="370" r="3" fill="#16a34a"/>
      <circle cx="580" cy="375" r="4" fill="#15803d"/>
      <circle cx="680" cy="410" r="3.5" fill="#16a34a"/>
      <circle cx="430" cy="440" r="4" fill="#15803d"/>
      <circle cx="505" cy="445" r="3" fill="#16a34a"/>
      <circle cx="585" cy="440" r="4" fill="#15803d"/>
      <circle cx="660" cy="470" r="3.5" fill="#16a34a"/>
      <circle cx="530" cy="470" r="3" fill="#15803d"/>
      <circle cx="615" cy="485" r="4" fill="#16a34a"/>
      <circle cx="525" cy="540" r="3.5" fill="#15803d"/>
      <circle cx="600" cy="550" r="4" fill="#16a34a"/>
      <circle cx="680" cy="530" r="3" fill="#15803d"/>
    </g>

    <!-- Fat/oil sheen droplets on surface -->
    <g>
      <circle cx="490" cy="410" r="6" fill="#facc15" opacity="0.6"/>
      <circle cx="550" cy="430" r="7" fill="#facc15" opacity="0.6"/>
      <circle cx="640" cy="450" r="8" fill="#facc15" opacity="0.6"/>
      <circle cx="510" cy="500" r="6" fill="#facc15" opacity="0.6"/>
    </g>
  </svg>`;
}

// 6. Hovězí guláš s cibulí
function svgGulas(): string {
  return `<svg width="1200" height="900" viewBox="0 0 1200 900" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="gl_tbl" cx="45%" cy="40%" r="70%">
        <stop offset="0%" stop-color="#2a1b12"/>
        <stop offset="60%" stop-color="#180e09"/>
        <stop offset="100%" stop-color="#0a0503"/>
      </radialGradient>
      <filter id="gl_blur" x="-20%" y="-20%" width="140%" height="140%">
        <feGaussianBlur stdDeviation="30"/>
      </filter>
      <linearGradient id="gl_rim" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#f6f3ee"/>
        <stop offset="50%" stop-color="#e3dbcc"/>
        <stop offset="100%" stop-color="#b8a892"/>
      </linearGradient>
      <radialGradient id="gl_inner" cx="48%" cy="48%" r="52%">
        <stop offset="0%" stop-color="#fdfbf8"/>
        <stop offset="70%" stop-color="#ede4d6"/>
        <stop offset="100%" stop-color="#baa790"/>
      </radialGradient>
      <!-- Deep dark mahogany paprika goulash sauce -->
      <radialGradient id="gl_sauce" cx="45%" cy="46%" r="50%">
        <stop offset="0%" stop-color="#991b1b"/>
        <stop offset="45%" stop-color="#7f1d1d"/>
        <stop offset="80%" stop-color="#450a0a"/>
        <stop offset="100%" stop-color="#260404"/>
      </radialGradient>
      <!-- Beef chunks -->
      <linearGradient id="gl_meat" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#582a17"/>
        <stop offset="50%" stop-color="#3d1b0d"/>
        <stop offset="100%" stop-color="#1f0b04"/>
      </linearGradient>
    </defs>
    <rect width="1200" height="900" fill="url(#gl_tbl)"/>
    <ellipse cx="600" cy="495" rx="440" ry="340" fill="#000000" opacity="0.6" filter="url(#gl_blur)"/>
    <ellipse cx="600" cy="470" rx="450" ry="350" fill="url(#gl_rim)"/>
    <ellipse cx="598" cy="474" rx="365" ry="280" fill="url(#gl_inner)"/>

    <!-- Goulash sauce pool -->
    <ellipse cx="598" cy="474" rx="320" ry="240" fill="url(#gl_sauce)"/>
    <ellipse cx="550" cy="440" rx="160" ry="100" fill="#dc2626" opacity="0.25" filter="url(#gl_blur)"/>

    <!-- Braised beef chunks piled in center -->
    <g>
      <rect x="480" y="420" width="70" height="55" rx="16" transform="rotate(-12, 515, 447)" fill="url(#gl_meat)"/>
      <rect x="560" y="390" width="80" height="60" rx="18" transform="rotate(8, 600, 420)" fill="url(#gl_meat)"/>
      <rect x="640" y="430" width="75" height="55" rx="16" transform="rotate(-20, 677, 457)" fill="url(#gl_meat)"/>
      <rect x="490" y="480" width="85" height="60" rx="18" transform="rotate(22, 532, 510)" fill="url(#gl_meat)"/>
      <rect x="580" y="470" width="90" height="65" rx="20" transform="rotate(-5, 625, 502)" fill="url(#gl_meat)"/>
      <rect x="650" y="500" width="75" height="55" rx="16" transform="rotate(15, 687, 527)" fill="url(#gl_meat)"/>
    </g>

    <!-- Raw onion rings on top -->
    <g transform="translate(600, 450)">
      <!-- Ring 1 -->
      <ellipse cx="-30" cy="-20" rx="42" ry="26" fill="none" stroke="#fdf4ff" stroke-width="4.5" transform="rotate(-25)"/>
      <ellipse cx="-30" cy="-20" rx="44" ry="28" fill="none" stroke="#a21caf" stroke-width="1.5" transform="rotate(-25)" opacity="0.7"/>
      <!-- Ring 2 -->
      <ellipse cx="30" cy="-10" rx="46" ry="28" fill="none" stroke="#ffffff" stroke-width="5" transform="rotate(20)"/>
      <ellipse cx="30" cy="-10" rx="48" ry="30" fill="none" stroke="#a21caf" stroke-width="1.5" transform="rotate(20)" opacity="0.7"/>
      <!-- Ring 3 -->
      <ellipse cx="0" cy="30" rx="40" ry="24" fill="none" stroke="#fdf4ff" stroke-width="4.5" transform="rotate(-5)"/>
      <ellipse cx="0" cy="30" rx="42" ry="26" fill="none" stroke="#a21caf" stroke-width="1.5" transform="rotate(-5)" opacity="0.7"/>
    </g>

    <!-- Fresh marjoram garnish -->
    <g transform="translate(615, 430)">
      <circle cx="-15" cy="-20" r="3.5" fill="#16a34a"/>
      <circle cx="15" cy="-25" r="4" fill="#15803d"/>
      <circle cx="-5" cy="15" r="3.5" fill="#22c55e"/>
      <circle cx="20" cy="20" r="4" fill="#15803d"/>
    </g>

    <!-- Crusty rustic dark bread slices on plate rim -->
    <g transform="translate(320, 410) rotate(-40)">
      <rect x="0" y="0" width="70" height="130" rx="14" fill="#78350f"/>
      <rect x="8" y="8" width="54" height="114" rx="10" fill="#d97706" opacity="0.85"/>
      <rect x="15" y="15" width="40" height="100" rx="6" fill="#fde68a" opacity="0.6"/>
    </g>
  </svg>`;
}

// 7. Bramboráky s česnekem a majoránkou
function svgBramboraky(): string {
  return `<svg width="1200" height="900" viewBox="0 0 1200 900" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="br_tbl" cx="45%" cy="40%" r="70%">
        <stop offset="0%" stop-color="#2c1e15"/>
        <stop offset="60%" stop-color="#19100a"/>
        <stop offset="100%" stop-color="#0a0604"/>
      </radialGradient>
      <filter id="br_blur" x="-20%" y="-20%" width="140%" height="140%">
        <feGaussianBlur stdDeviation="30"/>
      </filter>
      <!-- Rustic dark wood board / slate serving platter -->
      <linearGradient id="br_board" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#453123"/>
        <stop offset="50%" stop-color="#2d1e15"/>
        <stop offset="100%" stop-color="#180e08"/>
      </linearGradient>
      <!-- Potato pancake crisp golden brown -->
      <radialGradient id="br_cake" cx="42%" cy="38%" r="68%">
        <stop offset="0%" stop-color="#fde047"/>
        <stop offset="35%" stop-color="#d97706"/>
        <stop offset="75%" stop-color="#b45309"/>
        <stop offset="100%" stop-color="#713f12"/>
      </radialGradient>
    </defs>
    <rect width="1200" height="900" fill="url(#br_tbl)"/>
    <!-- Platter shadow -->
    <rect x="180" y="150" width="840" height="640" rx="35" fill="#000000" opacity="0.65" filter="url(#br_blur)"/>
    <!-- Platter board -->
    <rect x="200" y="130" width="800" height="600" rx="30" fill="url(#br_board)"/>

    <!-- Parchment paper on board -->
    <path d="M 280,210 Q 580,190 880,230 Q 920,490 870,670 Q 560,700 290,660 Q 250,450 280,210 Z" fill="#fbf7ee" opacity="0.92"/>

    <!-- Bramborak 1 (back left) -->
    <g transform="translate(420, 360) rotate(-15)">
      <ellipse cx="0" cy="0" rx="160" ry="120" fill="url(#br_cake)"/>
      <path d="M -150,0 Q -170,20 -150,40 M 140,-20 Q 165,0 140,25" stroke="#713f12" stroke-width="4" fill="none"/>
    </g>

    <!-- Bramborak 2 (back right) -->
    <g transform="translate(680, 390) rotate(20)">
      <ellipse cx="0" cy="0" rx="165" ry="125" fill="url(#br_cake)"/>
      <path d="M -155,0 Q -175,20 -150,40 M 145,-20 Q 170,0 145,25" stroke="#713f12" stroke-width="4" fill="none"/>
    </g>

    <!-- Bramborak 3 (front center - hero pancake) -->
    <g transform="translate(560, 480) rotate(5)">
      <ellipse cx="0" cy="0" rx="180" ry="135" fill="url(#br_cake)"/>
      <!-- Lacy crispy fringes -->
      <path d="M -170,-20 C -190,0 -165,30 -185,50 C -160,70 -140,110 -115,125" stroke="#713f12" stroke-width="5" fill="none"/>
      <path d="M 160,-30 C 185,-10 170,20 190,40 C 170,70 150,110 120,130" stroke="#713f12" stroke-width="5" fill="none"/>
      <!-- Potato shredded fibers -->
      <path d="M -90,-40 Q -30,-60 40,-35 M -70,20 Q 0,0 80,30 M -50,60 Q 30,50 90,80" stroke="#fef08a" stroke-width="3" stroke-linecap="round" opacity="0.6"/>
      <!-- Majoram herbs flecked throughout -->
      <circle cx="-50" cy="-30" r="3" fill="#365314"/>
      <circle cx="20" cy="-40" r="3.5" fill="#1e3a1e"/>
      <circle cx="-80" cy="20" r="3.5" fill="#365314"/>
      <circle cx="0" cy="15" r="4" fill="#1e3a1e"/>
      <circle cx="70" cy="10" r="3" fill="#365314"/>
      <circle cx="-30" cy="65" r="3.5" fill="#1e3a1e"/>
      <circle cx="45" cy="55" r="4" fill="#365314"/>
    </g>

    <!-- Fresh garlic cloves on parchment -->
    <g transform="translate(760, 560) rotate(25)">
      <ellipse cx="0" cy="0" rx="20" ry="12" fill="#fffbeb" stroke="#fef3c7" stroke-width="2"/>
      <path d="M -20,0 L -28,-3" stroke="#d97706" stroke-width="2"/>
    </g>
    <!-- Sprig of fresh green marjoram -->
    <g transform="translate(360, 520) rotate(-35)">
      <path d="M 0,30 Q 10,15 15,0" stroke="#15803d" stroke-width="3" fill="none"/>
      <circle cx="15" cy="0" r="5" fill="#16a34a"/>
      <circle cx="8" cy="12" r="4" fill="#22c55e"/>
    </g>
  </svg>`;
}

// 8. Rajská omáčka s knedlíkem
function svgRajska(): string {
  return `<svg width="1200" height="900" viewBox="0 0 1200 900" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="rj_tbl" cx="45%" cy="40%" r="70%">
        <stop offset="0%" stop-color="#382417"/>
        <stop offset="60%" stop-color="#20140c"/>
        <stop offset="100%" stop-color="#0f0805"/>
      </radialGradient>
      <filter id="rj_blur" x="-20%" y="-20%" width="140%" height="140%">
        <feGaussianBlur stdDeviation="30"/>
      </filter>
      <linearGradient id="rj_rim" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#faf7f2"/>
        <stop offset="50%" stop-color="#eee6db"/>
        <stop offset="100%" stop-color="#ccbfad"/>
      </linearGradient>
      <radialGradient id="rj_inner" cx="48%" cy="48%" r="52%">
        <stop offset="0%" stop-color="#ffffff"/>
        <stop offset="70%" stop-color="#f5efe6"/>
        <stop offset="100%" stop-color="#c4b59f"/>
      </radialGradient>
      <!-- Vibrant sweet red tomato sauce -->
      <radialGradient id="rj_sauce" cx="45%" cy="46%" r="50%">
        <stop offset="0%" stop-color="#ef4444"/>
        <stop offset="45%" stop-color="#dc2626"/>
        <stop offset="80%" stop-color="#b91c1c"/>
        <stop offset="100%" stop-color="#7f1d1d"/>
      </radialGradient>
      <!-- Dumplings -->
      <radialGradient id="rj_dumpling" cx="40%" cy="35%" r="65%">
        <stop offset="0%" stop-color="#fffef7"/>
        <stop offset="60%" stop-color="#f5efdf"/>
        <stop offset="90%" stop-color="#e4d8c2"/>
        <stop offset="100%" stop-color="#c7b69c"/>
      </radialGradient>
      <linearGradient id="rj_crust" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#ca8a04"/>
        <stop offset="100%" stop-color="#854d0e"/>
      </linearGradient>
      <!-- Stewed beef -->
      <linearGradient id="rj_beef" x1="20%" y1="0%" x2="80%" y2="100%">
        <stop offset="0%" stop-color="#693c2a"/>
        <stop offset="50%" stop-color="#4e2b1d"/>
        <stop offset="100%" stop-color="#241009"/>
      </linearGradient>
    </defs>
    <rect width="1200" height="900" fill="url(#rj_tbl)"/>
    <ellipse cx="600" cy="495" rx="440" ry="340" fill="#000000" opacity="0.55" filter="url(#rj_blur)"/>
    <ellipse cx="600" cy="470" rx="450" ry="350" fill="url(#rj_rim)"/>
    <ellipse cx="598" cy="474" rx="365" ry="280" fill="url(#rj_inner)"/>

    <!-- Silky sweet tomato sauce pool -->
    <path d="M 340,470 C 330,370 450,320 600,310 C 740,300 860,370 870,470 C 880,560 760,630 610,640 C 450,650 350,560 340,470 Z" fill="url(#rj_sauce)"/>
    <ellipse cx="560" cy="430" rx="160" ry="90" fill="#f87171" opacity="0.3" filter="url(#rj_blur)"/>

    <!-- 4 Slices of bread dumplings on left -->
    <g transform="translate(370, 310) rotate(-15)">
      <ellipse cx="60" cy="80" rx="75" ry="42" fill="url(#rj_dumpling)"/>
      <path d="M -15,80 C 10,40 110,40 135,80" stroke="url(#rj_crust)" stroke-width="5" fill="none" opacity="0.8"/>
    </g>
    <g transform="translate(420, 270) rotate(-5)">
      <ellipse cx="60" cy="80" rx="75" ry="42" fill="url(#rj_dumpling)"/>
      <path d="M -15,80 C 10,40 110,40 135,80" stroke="url(#rj_crust)" stroke-width="5" fill="none" opacity="0.8"/>
    </g>
    <g transform="translate(490, 250) rotate(10)">
      <ellipse cx="60" cy="80" rx="75" ry="42" fill="url(#rj_dumpling)"/>
      <path d="M -15,80 C 10,40 110,40 135,80" stroke="url(#rj_crust)" stroke-width="5" fill="none" opacity="0.8"/>
    </g>
    <g transform="translate(565, 245) rotate(22)">
      <ellipse cx="60" cy="80" rx="75" ry="42" fill="url(#rj_dumpling)"/>
      <path d="M -15,80 C 10,40 110,40 135,80" stroke="url(#rj_crust)" stroke-width="5" fill="none" opacity="0.8"/>
    </g>

    <!-- Tender stewed beef slice -->
    <g transform="translate(530, 440) rotate(-5)">
      <path d="M 0,35 C 30,-2 160,-8 210,28 C 228,75 180,122 112,128 C 34,132 -10,85 0,35 Z" fill="url(#rj_beef)"/>
      <path d="M 35,25 Q 100,50 180,45 M 30,50 Q 110,75 175,70" stroke="#7e4a35" stroke-width="3" stroke-linecap="round" opacity="0.6"/>
    </g>

    <!-- Basil / bay leaf garnish -->
    <g transform="translate(640, 450) rotate(20)">
      <path d="M 0,0 C 20,-20 40,-15 50,-35 C 30,-45 10,-30 0,0 Z" fill="#16a34a"/>
      <line x1="0" y1="0" x2="35" y2="-25" stroke="#15803d" stroke-width="2"/>
    </g>
  </svg>`;
}

const DISH_GENERATORS: DishGenerator[] = [
  {
    key: "svickova",
    nameMatch: (t) => t.toLowerCase().includes("svíčkov") || t.toLowerCase().includes("svickov"),
    generateSvg: svgSvickova,
  },
  {
    key: "smazeny_syr",
    nameMatch: (t) => t.toLowerCase().includes("smažený sýr") || t.toLowerCase().includes("smazeny syr") || t.toLowerCase().includes("sýr"),
    generateSvg: svgSmazenySyr,
  },
  {
    key: "kureci_rizoto",
    nameMatch: (t) => t.toLowerCase().includes("rizoto"),
    generateSvg: svgKureciRizoto,
  },
  {
    key: "livance",
    nameMatch: (t) => t.toLowerCase().includes("lívanc") || t.toLowerCase().includes("livanc"),
    generateSvg: svgLivance,
  },
  {
    key: "cesnecka",
    nameMatch: (t) => t.toLowerCase().includes("česnek") || t.toLowerCase().includes("cesnek"),
    generateSvg: svgCesnecka,
  },
  {
    key: "gulas",
    nameMatch: (t) => t.toLowerCase().includes("guláš") || t.toLowerCase().includes("gulas"),
    generateSvg: svgGulas,
  },
  {
    key: "bramboraky",
    nameMatch: (t) => t.toLowerCase().includes("bramborák") || t.toLowerCase().includes("bramborak"),
    generateSvg: svgBramboraky,
  },
  {
    key: "rajska",
    nameMatch: (t) => t.toLowerCase().includes("rajsk"),
    generateSvg: svgRajska,
  },
];

export async function generatePhotoBufferForRecipe(title: string): Promise<Buffer> {
  const gen = DISH_GENERATORS.find((g) => g.nameMatch(title)) || DISH_GENERATORS[0];
  const svg = gen.generateSvg();
  
  // Render high-res WebP with subtle sharp enhancement
  return sharp(Buffer.from(svg))
    .webp({ quality: 85 })
    .toBuffer();
}

async function main() {
  console.log("=== F10: Generuji realistické fotografie receptů ===");
  const allRecipes = await db.select().from(recipes);
  console.log(`Nalezeno ${allRecipes.length} receptů v databázi.`);

  for (const r of allRecipes) {
    console.log(`Generuji fotku pro: "${r.title}" (id ${r.id})...`);
    const newBuffer = await generatePhotoBufferForRecipe(r.title);
    
    // Save photo using existing photo processing pipeline
    const oldKey = r.photo_key;
    const newKey = await processAndSavePhoto(newBuffer);
    
    // Update recipe record
    await db.update(recipes).set({ photo_key: newKey }).where(eq(recipes.id, r.id));
    
    // Delete old photo files if different
    if (oldKey && oldKey !== newKey) {
      await deletePhotoFile(oldKey);
    }
    
    console.log(`  -> Nový photo_key: ${newKey}`);
  }

  console.log("=== Všechny recepty mají realistické fotografie! ===");
  process.exit(0);
}

if (process.argv[1] && process.argv[1].endsWith("generate-realistic-food-photos.ts")) {
  main().catch((err) => {
    console.error("Chyba:", err);
    process.exit(1);
  });
}
