// Parallel projection of a two-storey bakery. Repeated paths are shop details.
export function Blueprint() {
  return (
    <svg
      className="drawing"
      viewBox="0 0 400 274"
      role="img"
      aria-label="Architectural sketch of a bakery storefront"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.25"
      strokeLinejoin="round"
    >
      <defs>
        <pattern
          id="hatch"
          width="4"
          height="4"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(32)"
        >
          <path d="M0 0V4" stroke="currentColor" strokeWidth=".8" />
        </pattern>
        <g id="pane">
          <path d="M0 0h32v46H0zM3 3h26v40H3zM16 3v40M3 16h26M-3 46h38v4H-3z" />
          <path d="M5 40l6-9m8 3 7-11m-7 6 5-8" strokeWidth=".6" />
        </g>
        <g id="cross">
          <path d="M-5 0H5M0-5V5" />
        </g>
      </defs>
      <g strokeWidth=".65" opacity=".68">
        <path
          strokeDasharray="4 4"
          d="M31 67 226 3M35 217 208 272M194 267 365 210M60 97v136M216 45v228M315 50v188M90 188l268-89M58 107l210 69"
        />
        <path d="M37 198 227 260M175 274l187-62M35 85l187-62 142 45M45 82v115M40 87l10-10M40 202l10-10M334 65v149M329 70l10-10m-10 159 10-10" />
        <use href="#cross" x="60" y="58" />
        <use href="#cross" x="216" y="252" />
        <use href="#cross" x="352" y="214" />
      </g>
      <path fill="url(#hatch)" d="m43 190 160-53 151 55-136 47z" />
      <g transform="matrix(1 -.32 0 1 216 103)">
        <path fill="#ebf0fc" d="M0 0h99v130H0z" />
        <path fill="url(#hatch)" d="M0 0h99v130H0z" />
        <path fill="#f5f6ef" d="M10 9h76v104H10z" />
        <use href="#pane" x="15" y="16" />
        <use href="#pane" x="49" y="16" />
        <path d="M0 72h98M0 76h98M0 121h99" />
        <path fill="url(#hatch)" d="M14 83h66v26H14z" />
      </g>
      <g transform="matrix(1 .32 0 1 70 56)">
        <path fill="#f6f6f0" d="M0 0h146v130H0z" />
        <path d="M0 6h146M0 60h146v19H0zM0 123h146M6 61V5m134 0v55" />
        {[16, 57, 98].map((x) => (
          <use key={x} href="#pane" x={x} y="8" />
        ))}
        <text
          x="73"
          y="74"
          textAnchor="middle"
          fontFamily="serif"
          fontSize="14"
          letterSpacing="4"
          fill="currentColor"
          stroke="none"
        >
          BAKERY
        </text>
        <path d="M10 84h74v33H10zM10 111h74M35 84v32M60 84v32M95 82h37v48H95zM100 85h27v33h-27zM123 108v5" />
        <path d="M14 109q8-15 16 0zm28 0v-7h13v7zm23 0q7-17 15 0z" />
      </g>
      <path
        fill="#fafbf5"
        d="M64 48 165 16l156 50-105 34zM64 48v8l152 49 105-34v-5l-105 34z"
      />
      <path d="m79 48 87-27 138 45-88 28zM89 51l77-24 128 42M166 21v6" />
      <path fill="url(#hatch)" d="M64 48v8l152 49v-5z" />
      <g transform="matrix(1 .32 0 1 70 135)">
        {Array.from({ length: 14 }, (_, i) => (
          <path
            key={i}
            transform={"translate(" + i * 10.4 + " 0)"}
            fill={i % 2 ? "#fffef8" : "#3564dc"}
            d="M0 0h10.4L-3 16v3q-5 7-10.4 0v-3z"
          />
        ))}
        <path d="M-13 16h156M146 0v16h-13" />
      </g>
      <path
        fill="#fafbf5"
        d="m153 213 54 17-13 5-54-18zM140 217v5l54 18 13-5v-5m-13 5v5M79 176l-11 31 22 7 10-31zM100 183l6 25-11-4"
      />
      <path d="m81 183 13 4-6 19-14-5zM81 190l9 3m-10 1 8 3" />
      <g strokeWidth=".8">
        <path d="M111 87 72 38H22M284 122l40-36h53" />
        <circle cx="111" cy="87" r="3" fill="currentColor" />
        <circle cx="284" cy="122" r="3" fill="currentColor" />
      </g>
      <g fill="currentColor" stroke="none" fontSize="10" fontFamily="monospace">
        <text x="22" y="32">
          FIG. 01
        </text>
        <text x="325" y="80">
          A—01
        </text>
      </g>
    </svg>
  );
}
