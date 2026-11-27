import type { GameId } from "../shared/types";
export function GameArt({
  id,
  accent = "#dcad70",
}: {
  id: GameId | "musicquizly";
  accent?: string;
}) {
  const dark = "#322334",
    cream = "#fff1d2";
  const common = {
    stroke: dark,
    strokeWidth: 3,
    strokeLinejoin: "round" as const,
  };
  return (
    <svg
      className={`game-art art-${id}`}
      viewBox="0 0 360 218"
      role="img"
      aria-label={`${id} illustrated game cover`}
    >
      <defs>
        <pattern
          id={`dots-${id}`}
          width="22"
          height="22"
          patternUnits="userSpaceOnUse"
        >
          <circle cx="2" cy="2" r="1.3" fill={dark} opacity=".10" />
        </pattern>
        <linearGradient id={`shine-${id}`} x2="1" y2="1">
          <stop stopColor={accent} />
          <stop offset="1" stopColor={cream} />
        </linearGradient>
      </defs>
      <rect width="360" height="218" fill={accent} />
      <rect width="360" height="218" fill={`url(#dots-${id})`} />
      <circle cx="302" cy="22" r="95" fill={cream} opacity=".17" />
      <circle cx="43" cy="210" r="80" fill={cream} opacity=".16" />
      {id === "musicquizly" && (
        <g {...common}>
          <circle cx="180" cy="109" r="78" fill={dark} />
          <circle cx="180" cy="109" r="60" stroke={accent} fill="none" />
          <circle cx="180" cy="109" r="43" stroke={accent} fill="none" />
          <circle cx="180" cy="109" r="26" fill={cream} />
          <circle cx="180" cy="109" r="5" fill={dark} />
          <path d="M75 132V72l31-8v56m178 22V93l27-7v45" fill="none" />
          <ellipse cx="65" cy="134" rx="11" ry="8" fill={cream} />
          <ellipse cx="96" cy="122" rx="11" ry="8" fill={cream} />
          <ellipse cx="274" cy="144" rx="11" ry="8" fill={cream} />
          <ellipse cx="301" cy="133" rx="11" ry="8" fill={cream} />
          <path d="m285 46 3-10 3 10 10 3-10 3-3 10-3-10-10-3Z" fill={cream} />
        </g>
      )}
      {id === "buzzer" && (
        <g {...common}>
          <ellipse cx="180" cy="159" rx="93" ry="27" fill={dark} />
          <path d="M92 137v19c0 34 176 34 176 0v-19" fill={cream} />
          <ellipse cx="180" cy="137" rx="88" ry="30" fill={cream} />
          <path
            d="M114 122v14c0 27 132 27 132 0v-14c0-64-132-64-132 0Z"
            fill="#c74a75"
          />
          <ellipse cx="180" cy="119" rx="66" ry="25" fill="#ef85a4" />
          <path
            d="M104 72 89 53m167 20 16-20M180 63V34M71 112H48m241 0h24"
            fill="none"
            strokeWidth="5"
          />
          <path
            d="m175 101-10 20h15l-5 15 23-26h-17l6-9Z"
            fill={cream}
            stroke="none"
          />
        </g>
      )}
      {id === "feud" && (
        <g {...common}>
          <rect x="76" y="34" width="208" height="150" rx="17" fill={dark} />
          {[0, 1, 2].map((n) => (
            <g key={n}>
              <rect
                x="90"
                y={48 + n * 42}
                width="180"
                height="32"
                rx="5"
                fill={cream}
              />
              <circle cx="109" cy={64 + n * 42} r="9" fill={accent} />
              <path d={`M132 ${64 + n * 42}h93`} opacity=".35" />
              <text
                x="245"
                y={70 + n * 42}
                textAnchor="middle"
                fill={dark}
                stroke="none"
                fontSize="18"
              >
                {[30, 25, 20][n]}
              </text>
            </g>
          ))}
        </g>
      )}
      {id === "trivia" && (
        <g {...common}>
          <path d="M92 159L58 65l80-24 34 94z" fill={cream} />
          <path d="M173 54l111 22-24 118-111-22z" fill={dark} />
          <circle cx="202" cy="112" r="45" fill={accent} />
          <text
            x="202"
            y="132"
            textAnchor="middle"
            fontSize="65"
            fontFamily="Georgia"
            fill={dark}
            stroke="none"
          >
            ?
          </text>
          <path d="M79 80l32-9m-23 27l32-9M267 44v-15m-8 7h16" stroke={dark} />
        </g>
      )}
      {id === "categories" && (
        <g {...common}>
          {[
            ["A", 86, 53, -9],
            ["B", 164, 83, 8],
            ["C", 224, 41, 14],
          ].map(([letter, x, y, r]) => (
            <g key={letter} transform={`translate(${x} ${y}) rotate(${r})`}>
              <rect width="70" height="85" rx="9" fill={cream} />
              <text
                x="35"
                y="60"
                fontFamily="Georgia"
                fontSize="54"
                textAnchor="middle"
                fill={dark}
                stroke="none"
              >
                {letter}
              </text>
            </g>
          ))}
          <path d="M75 177c55 25 137 25 204-9" fill="none" />
        </g>
      )}
      {id === "drawing" && (
        <g {...common}>
          <rect
            x="78"
            y="35"
            width="153"
            height="148"
            rx="8"
            fill={cream}
            transform="rotate(-7 155 108)"
          />
          <path
            d="M113 138c-36-46 48-69 42-19s55 37 40-17"
            stroke={dark}
            strokeWidth="5"
            fill="none"
            strokeLinecap="round"
          />
          <path d="M217 125l46-81 17 10-46 81-27 21z" fill={dark} />
          <path d="M217 125l17 10-27 21z" fill={cream} />
          <circle cx="275" cy="157" r="10" fill={cream} />
        </g>
      )}
      {id === "clues" && (
        <g {...common}>
          <path d="M68 45h164v95h-86l-32 31v-31H68z" fill={cream} />
          <path d="M185 102h107v65h-37l-23 24v-24h-47z" fill={dark} />
          {[105, 149, 193].map((x) => (
            <circle key={x} cx={x} cy="91" r="8" fill={accent} stroke="none" />
          ))}
        </g>
      )}
      {id === "spelling" && (
        <g {...common}>
          <path d="M73 62q52-29 107 3v115q-55-32-107-3z" fill={cream} />
          <path d="M180 65q55-32 107-3v115q-52-29-107 3z" fill={cream} />
          <path
            d="M180 65v115M94 95l62 6m-62 17l62 6m-62 17l62 6"
            fill="none"
            opacity=".5"
          />
          <text
            x="229"
            y="139"
            textAnchor="middle"
            fontFamily="Georgia"
            fontSize="65"
            fill={dark}
            stroke="none"
          >
            Aa
          </text>
        </g>
      )}
      {id === "connections" && (
        <g {...common}>
          {Array.from({ length: 16 }, (_, i) => (
            <rect
              key={i}
              x={86 + (i % 4) * 49}
              y={28 + Math.floor(i / 4) * 43}
              width="41"
              height="35"
              rx="6"
              fill={i < 4 || i > 11 ? dark : cream}
              opacity={i > 7 && i < 12 ? 0.65 : 1}
            />
          ))}
        </g>
      )}
      {id === "emoji" && (
        <g>
          {[
            ["🍋", 75, 99, -15],
            ["🌙", 174, 76, 15],
            ["🧀", 235, 155, 8],
            ["✨", 119, 177, -8],
          ].map(([emoji, x, y, r]) => (
            <text
              key={emoji}
              x={x}
              y={y}
              fontSize="66"
              transform={`rotate(${r} ${x} ${y})`}
            >
              {emoji}
            </text>
          ))}
        </g>
      )}
      {id === "picture" && (
        <g {...common}>
          <rect
            x="70"
            y="35"
            width="191"
            height="146"
            rx="9"
            fill={cream}
            transform="rotate(-7 165 108)"
          />
          <path d="M92 149l45-49 32 30 33-61 47 68" fill={accent} />
          <circle cx="119" cy="68" r="13" fill={accent} />
          <circle cx="235" cy="133" r="39" fill={cream} />
          <circle cx="235" cy="133" r="29" fill={dark} />
          <path d="M263 161l25 27" strokeWidth="13" strokeLinecap="round" />
        </g>
      )}
      {id === "telephone" && (
        <g {...common}>
          {[0, 1, 2].map((n) => (
            <g
              key={n}
              transform={`translate(${52 + n * 91} ${38 + n * 19}) rotate(${n % 2 ? 7 : -7})`}
            >
              <rect
                width="78"
                height="110"
                rx="8"
                fill={n === 1 ? dark : cream}
              />
              {n === 1 ? (
                <path d="M18 45h44M18 59h44M18 73h28" stroke={cream} />
              ) : (
                <>
                  <circle cx="39" cy="42" r="17" fill={accent} />
                  <path d="M17 86q22-35 45 0" fill={accent} />
                </>
              )}
            </g>
          ))}
        </g>
      )}
      {id === "puzzle" && (
        <g {...common}>
          <rect x="74" y="61" width="210" height="121" rx="10" fill={cream} />
          <path d="M76 67l102 74 105-74" fill={accent} />
          <path d="M76 177l70-66m136 66l-69-66" fill="none" />
          <circle cx="180" cy="122" r="21" fill={dark} />
          <path
            d="M179 37l10-17m-35 19l-9-17m60 25l19-7"
            fill="none"
            strokeWidth="4"
          />
        </g>
      )}
      {id === "charades" && (
        <g {...common}>
          <path d="M61 27h238v157H61z" fill={dark} />
          <path d="M64 30q77 43 0 117zm232 0q-77 43 0 117z" fill={cream} />
          <circle cx="181" cy="68" r="17" fill={accent} />
          <path
            d="M181 86v48m0-31l-40-18m40 18l40-39m-40 70l-29 35m29-35l25 35"
            fill="none"
            stroke={accent}
            strokeWidth="9"
            strokeLinecap="round"
          />
          <path d="M52 186h256" strokeWidth="10" />
        </g>
      )}
      {id === "gratitude" && (
        <g {...common}>
          <path
            d="M180 166C55 92 116 25 180 81c64-56 125 11 0 85z"
            fill={cream}
          />
          <path
            d="M88 166l39 20m145-20l-39 20M180 37V19m-66 32l-9-16m141 16l9-16"
            fill="none"
            strokeLinecap="round"
          />
        </g>
      )}
      {id === "bluff" && (
        <g {...common}>
          <rect
            x="85"
            y="35"
            width="110"
            height="148"
            rx="12"
            fill={cream}
            transform="rotate(-14 140 109)"
          />
          <rect
            x="167"
            y="35"
            width="110"
            height="148"
            rx="12"
            fill={dark}
            transform="rotate(13 222 109)"
          />
          <path d="M194 103q29-34 51 0-22 42-51 0" fill={accent} />
          <path d="M101 68l24 17-24 17-24-17z" fill={accent} />
          <text
            x="221"
            y="153"
            textAnchor="middle"
            fill={cream}
            stroke="none"
            fontSize="28"
          >
            ?
          </text>
        </g>
      )}
      {id === "headsup" && (
        <g {...common}>
          <rect
            x="69"
            y="33"
            width="147"
            height="155"
            rx="14"
            fill={cream}
            transform="rotate(-8 143 110)"
          />
          <rect
            x="160"
            y="47"
            width="134"
            height="145"
            rx="14"
            fill={dark}
            transform="rotate(10 227 120)"
          />
          <circle cx="142" cy="88" r="26" fill={accent} />
          <path d="M101 154q41-67 82 0" fill={accent} />
          <circle cx="229" cy="103" r="26" fill={cream} />
          <path d="M188 166q41-67 82 0" fill={cream} />
          <path
            d="M273 29l5 13 14 1-11 9 3 14-12-8-12 8 4-14-11-9 14-1z"
            fill="#e2aa5f"
            stroke="none"
          />
          <path
            d="M41 110l-9-5m13 26l-12 3m26 20l-7 10"
            fill="none"
            strokeLinecap="round"
          />
        </g>
      )}
      {id === "predict" && (
        <g {...common}>
          <rect x="78" y="37" width="204" height="149" rx="13" fill={cream} />
          <path d="M104 157h152" fill="none" />
          <rect x="117" y="94" width="45" height="63" rx="6" fill={accent} />
          <rect x="196" y="65" width="45" height="92" rx="6" fill={dark} />
          <path
            d="M128 69l10 9 18-21m46-8l10 9 18-21"
            fill="none"
            strokeWidth="5"
          />
        </g>
      )}
      {id === "mafia" && (
        <g {...common}>
          <circle cx="266" cy="50" r="24" fill={cream} stroke="none" />
          <circle cx="277" cy="43" r="22" fill={accent} stroke="none" />
          <path
            d="M75 186V84l30-31 31 31v102m-5 0V64l48-42 50 42v122m-4 0V96l29-30 30 30v90z"
            fill={dark}
          />
          <path d="M61 187h237" strokeWidth="7" strokeLinecap="round" />
          {[97, 152, 195, 251].map((x, i) => (
            <rect
              key={x}
              x={x}
              y={i % 2 ? 89 : 111}
              width="12"
              height="22"
              rx="5"
              fill={cream}
              stroke="none"
            />
          ))}
          <path d="M165 185v-35q14-24 28 0v35" fill={accent} />
          <path
            d="M34 140q18-40 29 0m233-11q18-40 29 0"
            fill="none"
            stroke={cream}
            strokeWidth="2"
          />
          <path d="M107 67V37m146 43V49" fill="none" />
        </g>
      )}
      <path
        d="M29 36l3-9 3 9 9 3-9 3-3 9-3-9-9-3zM319 177l2-7 2 7 7 2-7 2-2 7-2-7-7-2z"
        fill={dark}
        opacity=".6"
      />
    </svg>
  );
}
