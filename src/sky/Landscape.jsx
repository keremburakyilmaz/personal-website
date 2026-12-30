import { moonPath } from './skyModel';
import './Landscape.css';

/* Six ridges, far to near, drawn on a 1440 × 900 field. */
const HILLS = [
  'M0 548C180 508 320 492 480 530S760 596 900 536S1200 462 1440 524V900H0Z',
  'M0 620C160 578 300 640 460 608S700 540 880 600S1180 660 1440 588V900H0Z',
  'M0 690C200 640 380 702 560 670S860 620 1040 682S1300 722 1440 668V900H0Z',
  'M0 752C220 710 400 772 620 740S940 700 1120 752S1340 782 1440 740V900H0Z',
  'M0 812C240 770 460 832 700 800S1040 770 1200 812S1380 832 1440 800V900H0Z',
  'M0 862C260 830 520 882 760 856S1120 836 1440 862V900H0Z',
];

/* The same stars on every visit: a small seeded generator, not Math.random. */
function scatterStars(count, seed) {
  let state = seed;
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
  return Array.from({ length: count }, (_, index) => ({
    x: Math.round(next() * 1440),
    y: Math.round(next() ** 1.5 * 520),
    r: (0.5 + next() * 1.1).toFixed(2),
    o: (0.35 + next() * 0.65).toFixed(2),
    twinkle: index % 6 === 0,
  }));
}

const STARS = scatterStars(110, 20261230);

function Hills({ fit, className }) {
  return (
    <svg className={`sky__hills ${className}`} viewBox="0 440 1440 460" preserveAspectRatio={fit}>
      {HILLS.map((ridge, index) => <path d={ridge} style={{ '--ridge': index }} key={ridge} />)}
    </svg>
  );
}

/*
  The backdrop of a scene. Every colour and position comes from the CSS
  variables that useSky puts on an ancestor; only the moon's shape is drawn here.
*/
export default function Landscape({ moon }) {
  return (
    <div className="sky sky--hero" aria-hidden="true">
      <div className="sky__gradient" />

      <svg className="sky__stars" viewBox="0 0 1440 560" preserveAspectRatio="xMidYMin slice">
        {STARS.map((star) => (
          <circle
            className={star.twinkle ? 'sky__star--twinkle' : undefined}
            cx={star.x}
            cy={star.y}
            r={star.r}
            opacity={star.o}
            key={`${star.x}-${star.y}`}
          />
        ))}
      </svg>

      <div className="sky__sun">
        <i className="sky__sun-glow" />
        <i className="sky__sun-disc" />
      </div>

      <div className="sky__moon" style={{ '--moon-lit': moon.illumination.toFixed(3) }}>
        <i className="sky__moon-glow" />
        <svg viewBox="-44 -44 88 88">
          <defs>
            <clipPath id="sky-moon-lit">
              <path d={moonPath(moon.phase)} transform={moon.litOnLeft ? 'scale(-1 1)' : undefined} />
            </clipPath>
          </defs>
          <circle className="sky__moon-shade" r="40" />
          <g clipPath="url(#sky-moon-lit)">
            <circle className="sky__moon-face" r="40" />
            <circle className="sky__moon-sea" cx="-13" cy="-12" r="10" />
            <circle className="sky__moon-sea" cx="12" cy="-4" r="7" />
            <circle className="sky__moon-sea" cx="-4" cy="15" r="8.5" />
            <circle className="sky__moon-sea" cx="19" cy="17" r="4.5" />
          </g>
        </svg>
      </div>

      <Hills className="sky__hills--wide" fit="none" />
      <Hills className="sky__hills--narrow" fit="xMidYMax slice" />
      <div className="sky__scrim" />
      <div className="sky__grain" />
    </div>
  );
}
