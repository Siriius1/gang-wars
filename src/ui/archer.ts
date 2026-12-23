// O arqueiro do telhado de cada base: o mesmo boneco recortado da gangue
// (rig.ts), com os braços posicionados para atirar. O braço da frente segura
// o arco apontado para o alvo; o de trás puxa a corda, solta e vai buscar a
// próxima flecha na aljava das costas.
//
// Sem estado: a pose sai só do tempo desde a última flechada, como os outros
// efeitos das bases. O motor atira uma flecha por segundo; a animação cabe
// nesse ciclo e termina com a corda puxada, esperando o próximo disparo.

import type { GangId } from "../sim/types";
import { ARROW_FLIGHT } from "./effects";
import { dressedParts, NO_GEAR, type Gear } from "./gear";
import { GANG_STYLE, OUTLINE } from "./palette";
import { PART_ORDER, type Point } from "./rig";
import { drawArcher, shade, unitRig } from "./sprites";

/** Altura do arqueiro no mundo: um pouco maior que os bonecos da rua. */
const HEIGHT = 30;

// Tempos do ciclo, em segundos depois do disparo.
/** A corda vibra e o arco dá um tranco. */
const RELEASE = 0.12;
/** A mão de trás chega na aljava. */
const REACH = 0.3;
/** A mão volta com a flecha e encaixa na corda. */
const NOCK = 0.48;
/** Corda puxada até o rosto. */
const DRAWN = 0.82;
/** Sem atirar há tanto tempo, baixa o arco e descansa. */
const RELAX = 2.2;

/** Ângulo (local, olhando para a direita) do arco baixado, em descanso. */
const REST_AIM = 1.05;

type Motion = {
  /** 0 = arco baixado, 1 = apontado para o alvo. */
  raise: number;
  /** Quanto a corda está puxada (0 a 1). */
  draw: number;
  /** Mão de trás a caminho da aljava (0 = na corda, 1 = na aljava). */
  reach: number;
  /** Flecha encaixada na corda. */
  nocked: boolean;
  /** Flecha na mão, voltando da aljava. */
  holding: boolean;
  /** Tranco e vibração logo depois do disparo (1 a 0). */
  snap: number;
};

const ease = (u: number): number => {
  const c = Math.min(1, Math.max(0, u));
  return c * c * (3 - 2 * c);
};

/** A pose do ciclo, pelo tempo desde o último disparo (Infinity: nunca). */
export function archerMotion(since: number): Motion {
  if (since < RELEASE) {
    return {
      raise: 1,
      draw: 0,
      reach: 0,
      nocked: false,
      holding: false,
      snap: 1 - since / RELEASE,
    };
  }
  if (since < REACH) {
    const u = (since - RELEASE) / (REACH - RELEASE);
    return {
      raise: 1,
      draw: 0,
      reach: ease(u),
      nocked: false,
      holding: false,
      snap: 0,
    };
  }
  if (since < NOCK) {
    const u = (since - REACH) / (NOCK - REACH);
    return {
      raise: 1,
      draw: 0,
      reach: 1 - ease(u),
      nocked: false,
      holding: true,
      snap: 0,
    };
  }
  const draw = ease((since - NOCK) / (DRAWN - NOCK));
  const raise = 1 - ease((since - RELAX) / 0.6);
  return {
    raise,
    // Descansando, alivia a corda.
    draw: draw * (0.35 + 0.65 * raise),
    reach: 0,
    nocked: true,
    holding: false,
    snap: 0,
  };
}

/**
 * Desenha o arqueiro com os pés em (x, y).
 * aim: ângulo do alvo no mundo. since: segundos desde a última flecha.
 * time: segundos de partida (para o leve tremor da corda puxada).
 */
export function drawRoofArcher(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  gang: GangId,
  aim: number,
  since: number,
  time: number,
  gear: Gear = NO_GEAR,
): void {
  const rig = unitRig(gang);
  if (!rig) {
    drawArcher(ctx, x, y - 9, GANG_STYLE[gang], aim);
    return;
  }
  const style = GANG_STYLE[gang];
  const motion = archerMotion(since);
  // A arte olha para a direita; espelha quando o alvo está à esquerda.
  const side = Math.cos(aim) >= 0 ? 1 : -1;
  let local = side > 0 ? aim : Math.PI - aim;
  if (local > Math.PI) local -= Math.PI * 2;
  // Alvo quase em cima ou embaixo: o braço não gira além disso.
  local = Math.max(-1.2, Math.min(1.25, local));
  const tremble =
    motion.draw > 0.95 ? Math.sin(time * 23) * 0.012 * motion.raise : 0;
  const armAim =
    REST_AIM + (local - REST_AIM) * motion.raise - motion.snap * 0.16 + tremble;
  const dir = { x: Math.cos(armAim), y: Math.sin(armAim) };
  // Perpendicular ao tiro: a direção do arco.
  const across = { x: -dir.y, y: dir.x };

  // Sombra e disco da cor da gangue nos pés, como nos bonecos da rua: sem
  // ele, o arqueiro cinza some no telhado cinza.
  ctx.fillStyle = "rgba(0,0,0,0.4)";
  ctx.beginPath();
  ctx.ellipse(x, y + 1.5, 11, 4.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = style.main;
  ctx.strokeStyle = style.dark;
  ctx.lineWidth = 1.2;
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  ctx.ellipse(x, y, 9, 3.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.globalAlpha = 1;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(side, 1);
  const k = HEIGHT / rig.h;
  ctx.scale(k, k);
  ctx.translate(-rig.w / 2, -rig.h);
  // Daqui em diante, tudo em pixels da imagem do boneco.
  const H = rig.h;

  // Braço da frente: segura o arco, apontado.
  const shoulderR = rig.pivots.armR;
  const handR = rig.hands.armR;
  const lengthR = Math.hypot(handR.x - shoulderR.x, handR.y - shoulderR.y);
  const baseR = Math.atan2(handR.y - shoulderR.y, handR.x - shoulderR.x);
  const grip = {
    x: shoulderR.x + Math.cos(armAim) * lengthR,
    y: shoulderR.y + Math.sin(armAim) * lengthR,
  };

  // Arco: pontas um pouco para trás da mão, barriga para a frente.
  const bow = H * 0.5;
  const tipA = {
    x: grip.x + across.x * bow * 0.5 - dir.x * bow * 0.1,
    y: grip.y + across.y * bow * 0.5 - dir.y * bow * 0.1,
  };
  const tipB = {
    x: grip.x - across.x * bow * 0.5 - dir.x * bow * 0.1,
    y: grip.y - across.y * bow * 0.5 - dir.y * bow * 0.1,
  };

  // Mão de trás: na corda (puxando), indo à aljava ou voltando dela.
  const shoulderL = rig.pivots.armL;
  const handL = rig.hands.armL;
  const lengthL = Math.hypot(handL.x - shoulderL.x, handL.y - shoulderL.y);
  const baseL = Math.atan2(handL.y - shoulderL.y, handL.x - shoulderL.x);
  const brace = bow * 0.2;
  const nockPoint = {
    x: grip.x - dir.x * (brace + motion.draw * bow * 0.5),
    y: grip.y - dir.y * (brace + motion.draw * bow * 0.5),
  };
  const toString = Math.atan2(
    nockPoint.y - shoulderL.y,
    nockPoint.x - shoulderL.x,
  );
  // A aljava fica nas costas, acima do ombro de trás.
  const quiver = { x: shoulderL.x - H * 0.06, y: shoulderL.y - H * 0.2 };
  const toQuiver = Math.atan2(quiver.y - shoulderL.y, quiver.x - shoulderL.x);
  let backAngle = toString + angleDelta(toString, toQuiver) * motion.reach;
  // Logo depois de soltar, a mão segue para trás.
  backAngle -= motion.snap * 0.5;
  const hand = {
    x: shoulderL.x + Math.cos(backAngle) * lengthL,
    y: shoulderL.y + Math.sin(backAngle) * lengthL,
  };

  drawQuiver(ctx, shoulderL, H, style.main);

  const parts = dressedParts(gang, rig, gear);
  const angles: Record<string, number> = {
    torso: 0,
    legL: 0,
    legR: 0,
    armL: backAngle - baseL,
    armR: armAim - baseR,
  };
  for (const name of PART_ORDER) {
    const pivot = rig.pivots[name];
    const angle = angles[name] ?? 0;
    if (angle === 0) {
      ctx.drawImage(parts[name], 0, 0);
      continue;
    }
    ctx.save();
    ctx.translate(pivot.x, pivot.y);
    ctx.rotate(angle);
    ctx.drawImage(parts[name], -pivot.x, -pivot.y);
    ctx.restore();
  }

  // Corda: presa na mão quando puxa; solta, vibra no meio.
  const onString = motion.nocked;
  const middle = onString
    ? hand
    : {
        x:
          (tipA.x + tipB.x) / 2 -
          dir.x * Math.sin(since * 120) * motion.snap * bow * 0.08,
        y:
          (tipA.y + tipB.y) / 2 -
          dir.y * Math.sin(since * 120) * motion.snap * bow * 0.08,
      };
  ctx.strokeStyle = "rgba(235,235,225,0.9)";
  ctx.lineWidth = H * 0.012;
  ctx.beginPath();
  ctx.moveTo(tipA.x, tipA.y);
  ctx.lineTo(middle.x, middle.y);
  ctx.lineTo(tipB.x, tipB.y);
  ctx.stroke();

  if (onString) {
    // Flecha encaixada: da mão até passar do arco, apoiada na empunhadura.
    const ax = grip.x - hand.x;
    const ay = grip.y - hand.y;
    const al = Math.hypot(ax, ay) || 1;
    drawArrow(ctx, hand, { x: ax / al, y: ay / al }, H * 0.6, H, style.main);
  } else if (motion.holding) {
    // Voltando da aljava com a flecha na mão, de ponta para cima.
    drawArrow(
      ctx,
      { x: hand.x - H * 0.05, y: hand.y + H * 0.12 },
      { x: 0.35, y: -1 },
      H * 0.42,
      H,
      style.main,
    );
  }

  drawBow(ctx, grip, tipA, tipB, dir, bow, H, style.main);
  ctx.restore();
}

/** Diferença entre dois ângulos, pelo caminho mais curto. */
function angleDelta(from: number, to: number): number {
  let d = to - from;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** Aljava de couro atravessada nas costas, com as penas aparecendo. */
function drawQuiver(
  ctx: CanvasRenderingContext2D,
  shoulder: Point,
  H: number,
  color: string,
): void {
  ctx.save();
  ctx.translate(shoulder.x - H * 0.02, shoulder.y + H * 0.08);
  ctx.rotate(-0.55);
  const w = H * 0.1;
  const l = H * 0.36;
  // Penas das flechas guardadas.
  for (let i = 0; i < 3; i++) {
    const fx = -w * 0.3 + i * w * 0.3;
    ctx.fillStyle = i === 1 ? "#f2efe6" : color;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = H * 0.01;
    ctx.beginPath();
    ctx.moveTo(fx, -l * 0.62);
    ctx.lineTo(fx - w * 0.22, -l * 0.62 - H * 0.08);
    ctx.lineTo(fx + w * 0.22, -l * 0.62 - H * 0.08);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = "#6b4226";
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = H * 0.018;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -l * 0.6, w, l, w * 0.3);
  ctx.fill();
  ctx.stroke();
  // Faixas de couro mais escuro.
  ctx.fillStyle = "#4a2c18";
  ctx.fillRect(-w / 2, -l * 0.45, w, l * 0.07);
  ctx.fillRect(-w / 2, l * 0.2, w, l * 0.07);
  ctx.restore();
}

/** Flecha: haste de madeira, ponta de ferro, penas na cor da gangue. */
export function drawArrow(
  ctx: CanvasRenderingContext2D,
  tail: Point,
  dir: Point,
  length: number,
  H: number,
  color: string,
): void {
  const head = { x: tail.x + dir.x * length, y: tail.y + dir.y * length };
  const nx = -dir.y;
  const ny = dir.x;
  ctx.lineCap = "round";
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = H * 0.03;
  ctx.beginPath();
  ctx.moveTo(tail.x, tail.y);
  ctx.lineTo(head.x, head.y);
  ctx.stroke();
  ctx.strokeStyle = "#c79a5f";
  ctx.lineWidth = H * 0.016;
  ctx.stroke();
  // Ponta.
  const tip = H * 0.07;
  ctx.fillStyle = "#dfe4ea";
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = H * 0.01;
  ctx.beginPath();
  ctx.moveTo(head.x + dir.x * tip, head.y + dir.y * tip);
  ctx.lineTo(head.x + nx * tip * 0.45, head.y + ny * tip * 0.45);
  ctx.lineTo(head.x - nx * tip * 0.45, head.y - ny * tip * 0.45);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Penas.
  const f = H * 0.09;
  ctx.fillStyle = color;
  for (const s of [1, -1]) {
    ctx.beginPath();
    ctx.moveTo(tail.x + dir.x * f * 1.2, tail.y + dir.y * f * 1.2);
    ctx.lineTo(tail.x + nx * s * f * 0.45, tail.y + ny * s * f * 0.45);
    ctx.lineTo(
      tail.x + dir.x * f * 0.1 + nx * s * f * 0.45,
      tail.y + dir.y * f * 0.1 + ny * s * f * 0.45,
    );
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}

/** Arco recurvo: madeira com contorno, empunhadura enrolada e pontas viradas. */
function drawBow(
  ctx: CanvasRenderingContext2D,
  grip: Point,
  tipA: Point,
  tipB: Point,
  dir: Point,
  bow: number,
  H: number,
  color: string,
): void {
  const belly = {
    x: grip.x + dir.x * bow * 0.3,
    y: grip.y + dir.y * bow * 0.3,
  };
  const curl = (tip: Point): Point => ({
    x: tip.x + dir.x * bow * 0.08,
    y: tip.y + dir.y * bow * 0.08,
  });
  const path = (): void => {
    ctx.beginPath();
    const a = curl(tipA);
    const b = curl(tipB);
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(tipA.x, tipA.y);
    ctx.quadraticCurveTo(belly.x, belly.y, tipB.x, tipB.y);
    ctx.lineTo(b.x, b.y);
  };
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  path();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = H * 0.06;
  ctx.stroke();
  path();
  ctx.strokeStyle = "#8a5329";
  ctx.lineWidth = H * 0.036;
  ctx.stroke();
  path();
  ctx.strokeStyle = shade("#8a5329", 0.35);
  ctx.lineWidth = H * 0.012;
  ctx.stroke();
  // Empunhadura enrolada na cor da gangue.
  ctx.fillStyle = color;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = H * 0.01;
  ctx.beginPath();
  ctx.arc(
    grip.x + dir.x * bow * 0.12,
    grip.y + dir.y * bow * 0.12,
    H * 0.035,
    0,
    Math.PI * 2,
  );
  ctx.fill();
  ctx.stroke();
}

/**
 * Flecha em voo: sobe e desce num arco (mais alto quanto mais longe), com a
 * sombra correndo reta no chão e um rastro claro. No fim, um estalo no alvo.
 */
export function drawFlyingArrow(
  ctx: CanvasRenderingContext2D,
  effect: { from: Point; to: Point; gang: GangId },
  p: number,
): void {
  const { from, to } = effect;
  const distance = Math.hypot(to.x - from.x, to.y - from.y);
  const lift = Math.min(90, 18 + distance * 0.14);
  // Altura da flecha (o desenho sai de 19 px acima do chão e acerta o peito).
  const at = (t: number): Point => ({
    x: from.x + (to.x - from.x) * t,
    y: from.y + (to.y - 12 - from.y) * t - Math.sin(t * Math.PI) * lift,
  });
  const ground = (t: number): Point => ({
    x: from.x + (to.x - from.x) * t,
    y: from.y + 19 + (to.y + 7 - from.y - 19) * t,
  });

  if (p >= ARROW_FLIGHT) {
    // Impacto: anel e lascas saindo do ponto de acerto.
    const u = (p - ARROW_FLIGHT) / (1 - ARROW_FLIGHT);
    const hit = at(1);
    ctx.strokeStyle = `rgba(255,236,190,${0.9 * (1 - u)})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(hit.x, hit.y, 3 + u * 9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = i * 1.7 + 0.4;
      const r0 = 2 + u * 6;
      const r1 = 4 + u * 12;
      ctx.moveTo(hit.x + Math.cos(a) * r0, hit.y + Math.sin(a) * r0);
      ctx.lineTo(hit.x + Math.cos(a) * r1, hit.y + Math.sin(a) * r1);
    }
    ctx.stroke();
    return;
  }

  const t = p / ARROW_FLIGHT;
  const pos = at(t);
  const ahead = at(Math.min(1, t + 0.02));
  const back = at(Math.max(0, t - 0.02));
  const angle = Math.atan2(ahead.y - back.y, ahead.x - back.x);

  // Sombra no chão, menor e mais clara quanto mais alta a flecha.
  const shadow = ground(t);
  const height = Math.sin(t * Math.PI) * lift;
  const groundAngle = Math.atan2(to.y - from.y, to.x - from.x);
  ctx.save();
  ctx.translate(shadow.x, shadow.y);
  ctx.rotate(groundAngle);
  ctx.fillStyle = `rgba(0,0,0,${0.28 - Math.min(0.18, height / 400)})`;
  ctx.beginPath();
  ctx.ellipse(0, 0, 9, 1.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Rastro: o caminho dos últimos instantes, sumindo.
  const trailStart = Math.max(0, t - 0.18);
  const gradientFrom = at(trailStart);
  const gradient = ctx.createLinearGradient(
    gradientFrom.x,
    gradientFrom.y,
    pos.x,
    pos.y,
  );
  gradient.addColorStop(0, "rgba(255,255,255,0)");
  gradient.addColorStop(1, "rgba(255,250,235,0.45)");
  ctx.strokeStyle = gradient;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let i = 0; i <= 6; i++) {
    const q = at(trailStart + ((t - trailStart) * i) / 6);
    if (i === 0) ctx.moveTo(q.x, q.y);
    else ctx.lineTo(q.x, q.y);
  }
  ctx.stroke();

  // A flecha: cauda atrás do ponto, ponta na frente.
  const length = 20;
  const dir = { x: Math.cos(angle), y: Math.sin(angle) };
  drawArrow(
    ctx,
    { x: pos.x - dir.x * length * 0.6, y: pos.y - dir.y * length * 0.6 },
    dir,
    length,
    30,
    GANG_STYLE[effect.gang].main,
  );
}
