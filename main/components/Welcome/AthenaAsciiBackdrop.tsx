const ATHENA_ASCII = `                .#.   .###############.
             .+###     +###########+.
           +######      #########+         ++
        .+########       #######.         ####+.
      +###########       .#####+         ########.
       .+##########.      +####+       .###########+
          .+########+      ####       +##############+
 #.           .+#####+     .#+       +########+++
 ###.             +###              ######+
.#####.              .    ..+.     +##++
+########++...          +#######.                    ..+
+###############+.     +#########.           ..++#######
################++     +#########+    .++###############
######+++..             #########     .+################
..                       .+###+.          ..++++########
               .++##+                             +#####
            .+######      .+      +##+              .###
 +################+      +##+      #####++.           .+
  .+#############.      +####.     .########++
    .+##########        ######       +##########++
       +######+        .######+       .###########+
         +###.        +########        +########.
           +        +##########+       +#####+
                 .##############.      ####+
                 ........+++++++.      #+.`;

const RING_TEXT = "ATHENA + ANALISIS BISNIS + DATA + KANVAS + ";

export function AthenaAsciiBackdrop() {
  return (
    <div className="athena-ascii" aria-hidden="true">
      <div className="athena-ascii-ring athena-ascii-ring-outer">
        <svg viewBox="0 0 720 720">
          <defs>
            <path
              id="athena-ring-outer-path"
              d="M360,360 m-300,0 a300,300 0 1,1 600,0 a300,300 0 1,1 -600,0"
            />
          </defs>
          <text>
            <textPath href="#athena-ring-outer-path">
              {RING_TEXT.repeat(2)}
            </textPath>
          </text>
        </svg>
      </div>

      <div className="athena-ascii-ring athena-ascii-ring-inner">
        <svg viewBox="0 0 720 720">
          <defs>
            <path
              id="athena-ring-inner-path"
              d="M360,360 m-232,0 a232,232 0 1,1 464,0 a232,232 0 1,1 -464,0"
            />
          </defs>
          <text>
            <textPath href="#athena-ring-inner-path">
              {RING_TEXT.repeat(2)}
            </textPath>
          </text>
        </svg>
      </div>

      <div className="athena-ascii-medallion">
        <div className="athena-ascii-coin">
          <div className="athena-ascii-face">
            <pre>{ATHENA_ASCII}</pre>
          </div>
          <div className="athena-ascii-face athena-ascii-face-back">
            <pre>{ATHENA_ASCII}</pre>
          </div>
        </div>
      </div>
    </div>
  );
}
