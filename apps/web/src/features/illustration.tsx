export default function Art() {
  return (
    <aside className="art" aria-hidden="true">
      <div>
        <h2>
          Every step toward
          <br />
          your next role.
        </h2>
        <p>
          Track applications, compare skills, and keep your job search
          organized.
        </p>
      </div>
      <svg viewBox="0 0 640 680" preserveAspectRatio="xMidYMax slice">
        <defs>
          <linearGradient id="sky" x2="0" y2="1">
            <stop stopColor="#d0eee4" />
            <stop offset=".62" stopColor="#ffeece" />
          </linearGradient>
          <linearGradient id="hill" x2=".8" y2="1">
            <stop stopColor="#72bea0" />
            <stop offset="1" stopColor="#1c7769" />
          </linearGradient>
          <filter id="paper">
            <feTurbulence
              type="fractalNoise"
              baseFrequency=".7"
              numOctaves="3"
              stitchTiles="stitch"
            />
          </filter>
          <path
            id="pine"
            d="M0 0l-10 30 5-2-10 23 8-3-13 25 18-3v10h4V70l18 3-13-25 8 3-10-23 5 2Z"
          />
        </defs>
        <rect width="640" height="680" fill="url(#sky)" />
        <circle cx="414" cy="320" r="100" fill="#ffb965" />
        <g fill="#fffdf3">
          <path d="M-20 312q55-8 88-4 37-41 83-6 44-7 78 10Z" />
          <path d="M462 272q34-9 63-4 27-27 53 0 41-1 75 4Z" />
        </g>
        <path
          d="M0 390L131 310l92 56 48-27 60 43 90-52 40 17 95-58 100 48V680H0"
          fill="#a2cbb5"
        />
        <path d="M0 335Q155 353 300 465L0 540" fill="#529a86" />
        <path
          d="M0 469Q171 419 326 377Q523 317 680 408V680H0"
          fill="url(#hill)"
        />
        <path d="M375 364v-87" stroke="#154d48" strokeWidth="4" />
        <path
          d="M377 277c24-14 40 12 69-2l-9 18 9 14c-29 14-50-12-69 2"
          fill="#ed6e43"
        />
        <path
          d="M375 364c-142 50 131 15 38 81l-35 7c122-71-152-39-3-88"
          fill="#ffe1a8"
        />
        <path d="M0 431Q260 497 660 381V680H0" fill="#19685c" />
        <path
          d="M409 439Q212 491 112 529l48 35Q235 485 438 433Z"
          fill="#ffdfaa"
        />
        <path d="M0 480Q302 511 672 621V700H0" fill="#0b504a" />
        <path
          d="M202 512C-48 615 584 519 264 700H85C532 528-111 627 168 505Z"
          fill="#ffdfa8"
        />
        <g fill="#103f3b">
          {[
            [42, 300, 2],
            [96, 374, 1.3],
            [130, 420, 0.82],
            [550, 321, 1.4],
            [598, 259, 2.4],
            [493, 382, 0.9],
            [18, 385, 1.6],
            [624, 350, 2.6],
          ].map(([x, y, s]) => (
            <use
              key={x}
              href="#pine"
              transform={"translate(" + x + " " + y + ") scale(" + s + ")"}
            />
          ))}
        </g>
        <path
          d="M640 475Q462 498 395 680H640M0 559Q78 569 137 680H0"
          fill="#083c38"
        />
        <g fill="none" stroke="#164f49" strokeWidth="3" strokeLinecap="round">
          <path d="M211 267q12-3 19 5 3-10 16-14M253 240q8-2 14 4 2-7 12-10M174 245q8-2 13 4 3-8 10-10" />
        </g>
        <rect width="640" height="680" filter="url(#paper)" opacity=".10" />
      </svg>
    </aside>
  );
}
