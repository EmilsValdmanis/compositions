import { useId, type ReactNode } from "react";
import { GameCard } from "#/game/cards/game-card";
import { m } from "#/paraglide/messages.js";

// Five columns of ink per glyph. The accent above Ī has its own row so both
// translations sit on the same baseline without scaling the wordmark down.
const letters: Record<string, string> = {
  A: "0e11111f111111",
  C: "0f10101010100f",
  I: "1f04040404041f",
  Ī: "1f04040404041f",
  J: "0702020212120c",
  K: "11121418141211",
  M: "111b1515111111",
  N: "11191915131311",
  O: "0e11111111110e",
  P: "1e11111e101010",
  S: "0f10100e01011e",
  T: "1f040404040404",
  Z: "1f01020408101f",
};

function printTitle(name: string) {
  let path = "";
  for (const [index, letter] of name.split("").entries()) {
    const x = index * 36;
    if (letter === "Ī") path += `M${x + 4} 0h24v4h-24z`;
    const rows = letters[letter]?.match(/../g) ?? [];
    for (const [row, bits] of rows.entries()) {
      const flags = Number.parseInt(bits, 16);
      for (let col = 0; col < 5; col++) {
        if (flags & (16 >> col)) path += `M${x + col * 5} ${8 + row * 9}h8v9h-8z`;
      }
    }
  }
  return path;
}

function Wordmark() {
  const id = useId();
  const title = m.app_name().toUpperCase();
  const width = title.length * 36;
  return (
    <svg
      role="img"
      aria-label={m.app_name()}
      className="tide-wordmark block h-auto w-full"
      viewBox={`-6 -4 ${width + 6} 86`}
    >
      <defs>
        <path id={id} d={printTitle(title)} />
        <pattern id={id + "-dots"} width="4" height="4" patternUnits="userSpaceOnUse">
          <path d="M0 0h2v2H0zM2 2h2v2H2z" fill="var(--title-foam)" />
        </pattern>
        <clipPath id={id + "-tint"}>
          <path d={`M0 50h${width}v24H0z`} />
        </clipPath>
      </defs>
      <g strokeLinejoin="round">
        <use
          href={"#" + id}
          stroke="var(--title-ink)"
          strokeWidth="8"
          fill="var(--title-ink)"
          y="5"
        />
        <use href={"#" + id} stroke="var(--title-edge)" strokeWidth="6" fill="var(--title-edge)" />
        <use href={"#" + id} fill="var(--title-face)" />
        <use href={"#" + id} fill={`url(#${id}-dots)`} clipPath={`url(#${id}-tint)`} />
      </g>
    </svg>
  );
}

export function TitleScreen({
  children,
  description,
}: {
  children: ReactNode;
  description?: string;
}) {
  return (
    <div className="title-screen m-auto flex w-full max-w-5xl flex-none flex-col items-center text-center">
      <h1 className="w-[min(92%,94dvh,45rem)]">
        <Wordmark />
      </h1>
      <div className="title-fan pointer-events-none flex" aria-hidden="true">
        <GameCard card={{ rank: 1, suit: 3 }} />
        <GameCard card={{ rank: 1, suit: 0 }} />
        <GameCard card={{ rank: 1, suit: 2 }} />
      </div>
      <div className="title-actions w-[86%] max-w-xs">{children}</div>
      {description ? (
        <p className="title-description mt-7 max-w-[29rem] text-intro/intro font-strong text-balance text-on-scene text-shadow-intro">
          {description}
        </p>
      ) : null}
    </div>
  );
}
