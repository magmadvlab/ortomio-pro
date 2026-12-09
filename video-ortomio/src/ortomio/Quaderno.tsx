import { AbsoluteFill, Composition, Sequence, interpolate, random, useCurrentFrame } from "remotion";
import { C, FPS, SANS, fadeIn, pop, useInter } from "../theme";
import { Logo } from "./ui";

// «Non perdi niente»: copione-quaderno-v4-perdite.md (30 s, 9:16, leva sulla perdita).
// Versione tutta in grafica animata: nessuna ripresa e nessun dato reale. Testi e dati del quaderno sono illustrativi.
// Zona sicura Meta: niente di importante nel 35% in basso (sotto y = 1250).

const W9 = 1080;
const H9 = 1920;
const SCENES = { s1: [0, 90], s2: [90, 240], s3: [240, 330], s4: [330, 630], s5: [630, 750], s6: [750, 900] } as const;
export const QUADERNO_FRAMES = 900;

const ROWS: [string, string, string][] = [
  ["12/05", "Vigneto nord", "Rame · 2 kg/ha"],
  ["14/05", "Vigneto nord", "Zolfo · 3 kg/ha"],
  ["", "", ""],
  ["19/05", "Orto sud", "Concime · 40 kg"],
  ["22/05", "Vigneto est", "Rame · 2 kg/ha"],
];

const Headline: React.FC<{ lines: string[]; from: number; top: number; size?: number; color?: string; gap?: number }> = ({ lines, from, top, size = 84, color = C.white, gap = 22 }) => {
  const f = useCurrentFrame();
  return (
    <div style={{ position: "absolute", left: 70, right: 70, top, fontFamily: SANS, fontWeight: 900, fontSize: size, lineHeight: 1.08, color, textAlign: "center", textShadow: "0 6px 30px rgba(0,0,0,0.5)" }}>
      {lines.map((l, i) => (
        <div key={l} style={{ marginBottom: gap, opacity: fadeIn(f, from + i * 14, 10), transform: `translateY(${(1 - pop(f, from + i * 14)) * 36}px)` }}>{l}</div>
      ))}
    </div>
  );
};

const Notebook: React.FC<{ circle?: boolean; rain?: boolean; complete?: boolean; scale?: number }> = ({ circle, rain, complete, scale = 1 }) => {
  const f = useCurrentFrame();
  const draw = interpolate(f, [30, 62], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const rows = complete ? ROWS.map((r, i) => (i === 2 ? ["16/05", "Orto nord", "Zolfo · 3 kg/ha"] : r)) : ROWS;
  return (
    <div style={{ position: "relative", width: 860, background: "#f3ecd8", borderRadius: 14, padding: "40px 36px", boxShadow: "0 40px 90px rgba(0,0,0,0.55)", transform: `scale(${scale}) rotate(-2deg)`, fontFamily: "'Courier New', monospace", color: "#2b3a5c", overflow: "hidden" }}>
      <div style={{ fontSize: 30, fontWeight: 700, letterSpacing: 4, marginBottom: 18, color: "#7a6a45" }}>REGISTRO TRATTAMENTI</div>
      {rows.map((r, i) => (
        <div key={i} style={{ display: "flex", gap: 20, height: 92, alignItems: "center", borderBottom: "3px solid #c9bfa0", fontSize: 38, filter: rain ? `blur(${interpolate(f, [0, 90], [0, 3.5], { extrapolateRight: "clamp" })}px)` : undefined }}>
          <span style={{ width: 130 }}>{r[0]}</span>
          <span style={{ flex: 1 }}>{r[1]}</span>
          <span>{r[2]}</span>
        </div>
      ))}
      {circle && (
        <svg width="860" height="700" viewBox="0 0 860 700" style={{ position: "absolute", left: 0, top: 0, pointerEvents: "none" }}>
          <ellipse cx="430" cy="330" rx="420" ry="62" fill="none" stroke="#d62828" strokeWidth="9" strokeLinecap="round" strokeDasharray="2300" strokeDashoffset={2300 * (1 - draw)} transform="rotate(-1.5 430 330)" />
        </svg>
      )}
      {rain &&
        Array.from({ length: 70 }).map((_, i) => {
          const x = random(`x${i}`) * 900;
          const sp = 26 + random(`s${i}`) * 22;
          const y = ((f * sp + random(`y${i}`) * 1200) % 1300) - 100;
          return <div key={i} style={{ position: "absolute", left: x, top: y, width: 3, height: 54, background: "rgba(120,160,200,0.55)", transform: "rotate(12deg)" }} />;
        })}
    </div>
  );
};

const Phone: React.FC<{ children: React.ReactNode; scale?: number }> = ({ children, scale = 1 }) => (
  <div style={{ width: 560, height: 1010, borderRadius: 64, background: "#0d1b19", padding: 18, boxShadow: "0 50px 100px rgba(0,0,0,0.6)", transform: `scale(${scale})` }}>
    <div style={{ width: "100%", height: "100%", borderRadius: 48, background: C.paper, overflow: "hidden", fontFamily: SANS, color: C.ink, padding: "36px 28px" }}>{children}</div>
  </div>
);

const Field: React.FC<{ label: string; value: string; from: number; warn?: boolean }> = ({ label, value, from, warn }) => {
  const f = useCurrentFrame();
  const chars = Math.round(interpolate(f, [from, from + 22], [0, value.length], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
  return (
    <div style={{ marginBottom: 20 }}>
      <div style={{ fontSize: 22, fontWeight: 700, color: C.muted, letterSpacing: 1 }}>{label}</div>
      <div style={{ marginTop: 6, fontSize: 34, fontWeight: 700, padding: "14px 18px", borderRadius: 14, background: C.white, border: `3px solid ${warn ? C.amber : C.line}`, minHeight: 34 }}>{value.slice(0, chars)}</div>
    </div>
  );
};

const FormScene: React.FC = () => {
  const f = useCurrentFrame();
  const warnOn = f >= 100 && f < 170;
  const fixed = f >= 170;
  return (
    <AbsoluteFill style={{ alignItems: "center", paddingTop: 330 }}>
      <Phone scale={0.82}>
        <div style={{ fontSize: 28, fontWeight: 800, color: C.petrol, marginBottom: 22 }}>Nuovo trattamento</div>
        <Field label="CAMPO" value="Vigneto nord" from={20} />
        <Field label="PRODOTTO" value="Zolfo bagnabile" from={44} />
        <Field label="DOSE" value={fixed ? "3 kg/ha" : ""} from={172} warn={warnOn} />
        {warnOn && (
          <div style={{ background: "#fdf0d8", border: `3px solid ${C.amber}`, borderRadius: 16, padding: "16px 20px", fontSize: 27, fontWeight: 700, color: "#7a4d10", opacity: fadeIn(f, 100, 8) }}>Manca la dose. Senza, la riga resta incompleta.</div>
        )}
        {fixed && (
          <div style={{ marginTop: 18, background: C.ok, color: C.white, borderRadius: 16, padding: "18px 20px", fontSize: 32, fontWeight: 800, textAlign: "center", opacity: fadeIn(f, 200, 8) }}>✓ Registrato</div>
        )}
        {f >= 130 && !fixed && <div style={{ marginTop: 14, fontSize: 24, color: C.muted }}>Il perché: protezione preventiva dalla peronospora.</div>}
      </Phone>
    </AbsoluteFill>
  );
};

const Film: React.FC = () => {
  useInter();
  return (
    <AbsoluteFill style={{ background: C.night, fontFamily: SANS }}>
      <Sequence from={SCENES.s1[0]} durationInFrames={SCENES.s1[1] - SCENES.s1[0]} premountFor={FPS}>
        <AbsoluteFill style={{ background: "linear-gradient(180deg,#2a1f12,#0b2a26)", alignItems: "center", paddingTop: 640 }}>
          <Notebook circle />
        </AbsoluteFill>
        <Headline lines={["Una riga dimenticata,", "e perdi una parte dei", "fondi PAC."]} from={0} top={170} size={88} />
      </Sequence>

      <Sequence from={SCENES.s2[0]} durationInFrames={SCENES.s2[1] - SCENES.s2[0]} premountFor={FPS}>
        <AbsoluteFill style={{ background: "linear-gradient(180deg,#1b2733,#0b2a26)", alignItems: "center", paddingTop: 700 }}>
          <Notebook rain />
        </AbsoluteFill>
        <Headline lines={["Perdi il filo.", "Perdi pagine.", "Perdi la sicurezza di aver scritto tutto."]} from={4} top={150} size={78} gap={26} />
      </Sequence>

      <Sequence from={SCENES.s3[0]} durationInFrames={SCENES.s3[1] - SCENES.s3[0]} premountFor={FPS}>
        <AbsoluteFill style={{ background: C.petrolDark, justifyContent: "center", alignItems: "center", paddingBottom: 300 }}>
          <div style={{ background: C.white, borderRadius: 28, padding: "26px 36px" }}><Logo height={230} /></div>
        </AbsoluteFill>
        <Headline lines={["Con OrtoMio", "non perdi niente."]} from={10} top={1000} size={96} color={C.white} />
      </Sequence>

      <Sequence from={SCENES.s4[0]} durationInFrames={SCENES.s4[1] - SCENES.s4[0]} premountFor={FPS}>
        <AbsoluteFill style={{ background: C.petrolDark }} />
        <FormScene />
        <Headline lines={["Lo scrivi dal campo,", "a lavoro finito."]} from={4} top={110} size={70} />
        <div style={{ position: "absolute", left: 70, right: 70, top: 1290, textAlign: "center" }} />
      </Sequence>

      <Sequence from={SCENES.s5[0]} durationInFrames={SCENES.s5[1] - SCENES.s5[0]} premountFor={FPS}>
        <AbsoluteFill style={{ background: "linear-gradient(180deg,#0f3d36,#0b2a26)", alignItems: "center", paddingTop: 560 }}>
          <Notebook complete scale={0.78} />
        </AbsoluteFill>
        <Headline lines={["Nessuna riga persa.", "La sera torna tua."]} from={6} top={150} size={88} />
      </Sequence>

      <Sequence from={SCENES.s6[0]} durationInFrames={SCENES.s6[1] - SCENES.s6[0]} premountFor={FPS}>
        <AbsoluteFill style={{ background: C.petrolDark, justifyContent: "center", alignItems: "center", textAlign: "center", padding: "0 70px", paddingBottom: 380 }}>
          <div style={{ background: C.white, borderRadius: 28, padding: "24px 34px" }}><Logo height={230} /></div>
          <div style={{ fontSize: 64, fontWeight: 900, color: C.white, marginTop: 44, lineHeight: 1.1 }}>Il quaderno in regola, senza fatica.</div>
          <div style={{ marginTop: 44, background: C.gold, color: C.night, borderRadius: 999, padding: "20px 44px", fontSize: 42, fontWeight: 900 }}>Prenota la prova guidata</div>
        </AbsoluteFill>
      </Sequence>
    </AbsoluteFill>
  );
};

export const QuadernoComposition = () => (
  <Composition id="OrtoMio-Quaderno-Perdite-9x16" component={Film} durationInFrames={QUADERNO_FRAMES} fps={FPS} width={W9} height={H9} />
);
